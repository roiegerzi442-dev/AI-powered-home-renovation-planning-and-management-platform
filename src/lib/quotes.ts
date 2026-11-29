import { addVat, DEFAULT_VAT_RATE, stripVat, sum, type Agorot } from "./money";
import { boqTotals, itemRange } from "./boq";
import type { BoqItem, Quote } from "./schemas";

export const quoteSubtotal = (q: Quote): Agorot => sum(q.items.map((i) => i.totalAgorot));

/** Line items must reconcile with materials+labor split when both are given. */
export const itemSplitReconciles = (q: Quote): boolean =>
  q.items.every((i) => i.materialsAgorot === undefined || i.laborAgorot === undefined || i.materialsAgorot + i.laborAgorot === i.totalAgorot);

export type NormalizedQuote = { displayedTotal: Agorot; exVat: Agorot; inclVat: Agorot; vatAssumed: boolean };

/** Normalise to ex/incl-VAT. 'unspecified' is conservatively treated as EXCLUDING VAT (higher cost) and flagged. */
export function normalizeQuote(q: Quote, rate = DEFAULT_VAT_RATE): NormalizedQuote {
  const displayed = quoteSubtotal(q);
  if (q.vat === "included") return { displayedTotal: displayed, exVat: stripVat(displayed, rate), inclVat: displayed, vatAssumed: false };
  return { displayedTotal: displayed, exVat: displayed, inclVat: addVat(displayed, rate), vatAssumed: q.vat === "unspecified" };
}

export type CoverageStatus = "covered" | "missing" | "unclear";
export type FlagSeverity = "high" | "medium" | "low";
export type QuoteFlag = { code: string; severity: FlagSeverity; text: string };
export type QuoteAnalysis = {
  coverage: Record<string, { status: CoverageStatus; amount: Agorot | null; spec?: string; note?: string }>;
  missingKeys: string[]; unclearKeys: string[]; flags: QuoteFlag[];
  /** Allowance (incl. VAT) for work missing/unclear in the quote, estimated from the BOQ midpoint. Missing is NEVER zero. */
  allowanceInclVat: Agorot;
};

export const CRITICAL_KEYS = ["waste_removal", "waterproofing"];

export function analyzeQuote(q: Quote, boq: BoqItem[], opts: { rate?: number; unclearFactor?: number; minWarrantyMonths?: number } = {}): QuoteAnalysis {
  const rate = opts.rate ?? DEFAULT_VAT_RATE, unclearFactor = opts.unclearFactor ?? 0.5, minW = opts.minWarrantyMonths ?? 24;
  const coverage: QuoteAnalysis["coverage"] = {};
  const missingKeys: string[] = [], unclearKeys: string[] = [];
  let allowanceEx = 0;
  const flags: QuoteFlag[] = [];
  for (const b of boq) {
    const qi = q.items.filter((i) => i.boqKey === b.key);
    if (!qi.length) {
      coverage[b.key] = { status: "missing", amount: null };
      missingKeys.push(b.key);
      allowanceEx += itemRange(b).mid;
      flags.push({ code: `missing:${b.key}`, severity: CRITICAL_KEYS.includes(b.key) ? "high" : "medium", text: `חסר בהצעה: ${b.category}. נוספה הערכת עלות מהכתב הכמויות (לא אפס).` });
    } else {
      const amount = sum(qi.map((i) => i.totalAgorot));
      const unclear = qi.some((i) => i.unclear);
      coverage[b.key] = { status: unclear ? "unclear" : "covered", amount, spec: qi.map((i) => i.spec).filter(Boolean).join("; ") || undefined, note: qi.map((i) => i.note).filter(Boolean).join("; ") || undefined };
      if (unclear) {
        unclearKeys.push(b.key);
        allowanceEx += Math.round(itemRange(b).mid * unclearFactor);
        flags.push({ code: `unclear:${b.key}`, severity: "medium", text: `היקף לא ברור: ${b.category}${qi[0].note ? ` — ${qi[0].note}` : ""}` });
      }
    }
  }
  if (q.vat === "unspecified") flags.push({ code: "vat", severity: "high", text: 'לא צוין אם המחיר כולל מע"מ. בהשוואה הוא נחשב ללא מע"מ — יש לברר.' });
  if (q.vat === "excluded") flags.push({ code: "vat-excl", severity: "medium", text: 'המחיר המוצג אינו כולל מע"מ; בהשוואה נוסף מע"מ.' });
  if (q.warrantyMonths === null) flags.push({ code: "warranty-none", severity: "medium", text: "לא צוינה אחריות." });
  else if (q.warrantyMonths < minW) flags.push({ code: "warranty-short", severity: "medium", text: `אחריות קצרה (${q.warrantyMonths} חודשים).` });
  if (q.validUntil === null) flags.push({ code: "expiry", severity: "low", text: "לא צוין תוקף להצעה." });
  for (const e of q.exclusions) flags.push({ code: `excl:${e}`, severity: "low", text: `החרגה: ${e}` });
  return { coverage, missingKeys, unclearKeys, flags, allowanceInclVat: addVat(allowanceEx, rate) };
}

export type ComparisonRow = { key: string; category: string; boqMid: Agorot; cells: Record<string, { status: CoverageStatus; amount: Agorot | null; spec?: string; note?: string }> };

export function compareQuotes(quotes: Quote[], boq: BoqItem[], opts: { rate?: number; unclearFactor?: number } = {}) {
  const analyses = Object.fromEntries(quotes.map((q) => [q.id, analyzeQuote(q, boq, opts)]));
  const normalized = Object.fromEntries(quotes.map((q) => [q.id, normalizeQuote(q, opts.rate)]));
  const rows: ComparisonRow[] = boq.map((b) => ({ key: b.key, category: b.category, boqMid: itemRange(b).mid, cells: Object.fromEntries(quotes.map((q) => [q.id, analyses[q.id].coverage[b.key]])) }));
  const adjusted = Object.fromEntries(quotes.map((q) => [q.id, normalized[q.id].inclVat + analyses[q.id].allowanceInclVat]));
  const cheapestDisplayed = [...quotes].sort((a, b) => normalized[a.id].displayedTotal - normalized[b.id].displayedTotal)[0]?.id ?? null;
  const lowestAdjusted = [...quotes].sort((a, b) => adjusted[a.id] - adjusted[b.id])[0]?.id ?? null;
  return { rows, analyses, normalized, adjusted, cheapestDisplayed, lowestAdjusted, boqTotals: boqTotals(boq, opts.rate) };
}

/** Deterministic Hebrew explanation (template-based, not AI). Does not recommend a contractor solely on price. */
export function explainComparison(quotes: Quote[], boq: BoqItem[], opts: { rate?: number } = {}): string[] {
  const c = compareQuotes(quotes, boq, opts);
  const out: string[] = [];
  const name = (id: string) => quotes.find((q) => q.id === id)?.contractorName ?? id;
  if (c.cheapestDisplayed && c.lowestAdjusted && c.cheapestDisplayed !== c.lowestAdjusted)
    out.push(`ההצעה הזולה ביותר כפי שמוצגת (${name(c.cheapestDisplayed)}) אינה הזולה ביותר לאחר נרמול מע"מ והוספת עבודות חסרות. לאחר ההתאמה הזולה ביותר היא ${name(c.lowestAdjusted)}.`);
  for (const q of quotes) {
    const a = c.analyses[q.id];
    if (a.missingKeys.length) out.push(`${q.contractorName}: חסרים ${a.missingKeys.map((k) => boq.find((b) => b.key === k)?.category).join(", ")}. אלה אינם בעלות אפס — הוערכה תוספת של כ-${Math.round(a.allowanceInclVat / 100).toLocaleString("he-IL")} ₪ כולל מע"מ.`);
    if (q.vat !== "included") out.push(`${q.contractorName}: המחיר ${q.vat === "excluded" ? 'אינו כולל' : "לא מוגדר ביחס ל"}מע"מ.`);
  }
  out.push("הבחירה צריכה להתבסס גם על אחריות, תנאי תשלום, ניסיון וחוות דעת — ולא רק על המחיר. מומלץ לבקש הבהרות בכתב לפני החלטה.");
  return out;
}

/** Specific questions to send to a contractor, derived from analysis flags. */
export function questionsForContractor(q: Quote, boq: BoqItem[]): string[] {
  const a = analyzeQuote(q, boq);
  const qs: string[] = [];
  for (const k of a.missingKeys) {
    const cat = boq.find((b) => b.key === k)?.category ?? k;
    qs.push(k === "waterproofing" ? "האם ההצעה כוללת איטום מלא של הרצפה והקירות הרטובים, כולל בדיקת הצפה ואחריות איטום בכתב?" : k === "waste_removal" ? "האם פינוי הפסולת והמכולה כלולים במחיר? אם לא, מה העלות?" : `האם עבודות ${cat} כלולות בהצעה? אם לא, מה העלות הנוספת?`);
  }
  for (const k of a.unclearKeys) qs.push(`נא לפרט את היקף ומפרט ${boq.find((b) => b.key === k)?.category ?? k}: חומרים, שכבות ואחריות.`);
  if (q.vat !== "included") qs.push('האם המחיר כולל מע"מ? נא לאשר בכתב את הסכום הסופי לתשלום.');
  if (q.warrantyMonths === null || q.warrantyMonths < 24) qs.push("מהי תקופת האחריות על העבודה ועל האיטום בנפרד?");
  qs.push("מהו לוח התשלומים המוצע, ואילו אבני דרך מותנות בתשלום?");
  return qs;
}
