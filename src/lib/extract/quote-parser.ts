import { DEFAULT_VAT_RATE } from "../money";

/**
 * Deterministic parser for contractor quotes / invoices given as plain text (typed, pasted, PDF text layer or OCR output).
 * It is NOT AI: it recognises common Hebrew patterns and always returns a CANDIDATE plus warnings. The user must review it.
 */
export type ParsedItem = { description: string; boqKey: string | null; totalAgorot: number };
export type ParsedDocument = {
  items: ParsedItem[]; vat: "included" | "excluded" | "unspecified"; warrantyMonths: number | null; durationDays: number | null;
  paymentTerms: string; validUntil: string | null; exclusions: string[]; statedTotalAgorot: number | null; warnings: string[];
};

export const KEY_PATTERNS: [RegExp, string][] = [
  [/פירוק|הריסה|הריסת|שבירה|פינוי\s*ריצוף/, "demolition"],
  [/פינוי|מכולה|פסולת|גרוטאות|הובלת\s*פסולת/, "waste_removal"],
  [/איטום|איטומים|הצפה|ממברנה/, "waterproofing"],
  [/אינסטלצי|אינסטלטור|צנרת|ביוב|ניקוז/, "plumbing"],
  [/חשמל|חשמלאי|נקודות\s*חשמל|לוח\s*חשמל/, "electrical"],
  [/חיפוי|קרמיקה|אריחי\s*קיר|קירות/, "wall_tiling"],
  [/ריצוף|אריחי\s*רצפה|רצפה/, "floor_tiling"],
  [/ארון\s*אמבטיה|ארון|נגרות|מגירות/, "vanity"],
  [/כלים\s*סניטריים|סניטרי|אסלה|כיור|מקלחון|סוללה|ברז|אמבטיה/, "fixtures"],
  [/צביעה|צבע|טיח|שפכטל|תקרה/, "ceiling_paint"],
];

const toAscii = (s: string) => s.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "").replace(/[״“”]/g, '"').replace(/[׳’‘]/g, "'").replace(/[–—−]/g, "-");
const UNIT_AFTER = /^\s*(?:מ["']?ר|מ"ר|מטר|מ'|ימי?\s*עבודה|ימים|יום|חודשים|חודש|שנים|שנה|שנות|%|אחוז|יח["']?|יחידות|נקודות|ס"מ|מ"מ)/;
const NUM = /(\d{1,3}(?:[,\u00a0 ]\d{3})+|\d+)(?:\.(\d{1,2}))?/g;

/** Candidate money amounts on a line (agorot), skipping numbers that carry a unit (areas, days, percentages). */
export function amountsInLine(line: string): number[] {
  const out: number[] = [];
  const s = toAscii(line);
  for (const m of s.matchAll(NUM)) {
    const after = s.slice((m.index ?? 0) + m[0].length), before = s.slice(0, m.index ?? 0);
    if (UNIT_AFTER.test(after)) continue;
    if (/(?:מע"מ|מעמ|VAT)\s*$/i.test(before) && /^\s*%/.test(after)) continue;
    const intPart = m[1].replace(/[,\u00a0 ]/g, "");
    const v = parseFloat(`${intPart}.${m[2] ?? "0"}`);
    if (v >= 10 && v < 10_000_000) out.push(Math.round(v * 100));
  }
  return out;
}

const dateIso = (s: string): string | null => {
  const m = s.match(/(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})/);
  if (m) { const y = m[3].length === 2 ? `20${m[3]}` : m[3]; return `${y}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`; }
  const i = s.match(/(\d{4})-(\d{2})-(\d{2})/);
  return i ? i[0] : null;
};

export function parseQuoteDocument(raw: string, rate = DEFAULT_VAT_RATE): ParsedDocument {
  const text = toAscii(raw);
  const lines = text.split(/\r?\n/).map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
  const warnings: string[] = [];
  const exclusions: string[] = [];
  const items: ParsedItem[] = [];
  let vatIncl = false, vatExcl = false, statedTotal: number | null = null;
  let warrantyMonths: number | null = null, durationDays: number | null = null, paymentTerms = "", validUntil: string | null = null;

  const VAT_EXCL = /(לא\s*כולל|ללא|בתוספת|לפני|\+)\s*מע"?מ/;
  const VAT_INCL = /כולל\s*מע"?מ/;

  for (const line of lines) {
    if (VAT_EXCL.test(line)) vatExcl = true; else if (VAT_INCL.test(line)) vatIncl = true;

    const w = line.match(/אחריות[^\d\n]{0,25}(\d+)\s*(חודשים|חודש|שנים|שנה|שנות)/) ?? line.match(/(\d+)\s*(שנות|שנים|חודשי)\s*אחריות/);
    if (w) warrantyMonths = Math.max(warrantyMonths ?? 0, /שנ/.test(w[2]) ? Number(w[1]) * 12 : Number(w[1]));

    if (/(משך|זמן\s*ביצוע|תוך|לוח\s*זמנים|ביצוע)/.test(line)) {
      const d = line.match(/(\d+)\s*(?:ימי\s*עבודה|ימים|יום)/); if (d) durationDays = Number(d[1]);
      const wk = line.match(/(\d+)\s*שבועות/); if (wk && durationDays === null) durationDays = Number(wk[1]) * 7;
    }
    if (/^(תנאי\s*תשלום|תשלום)(?=[\s:\-]|$)/.test(line) && !paymentTerms) paymentTerms = line.replace(/^(תנאי\s*תשלום|תשלום)\s*[:\-]?\s*/, "");
    if (/(תוקף|בתוקף\s*עד)/.test(line)) validUntil = dateIso(line) ?? validUntil;
    if (/^(החרגות|לא\s*כולל)(?=[\s:\-]|$)/.test(line) || (/לא\s*כולל/.test(line) && !/מע"?מ/.test(line))) exclusions.push(line.replace(/^(החרגות)\s*[:\-]?\s*/, "").trim());

    if (/(סה"?כ|סך\s*הכל|סך\s*הכול|לתשלום|total)/i.test(line)) {
      const a = amountsInLine(line); if (a.length) statedTotal = Math.max(statedTotal ?? 0, ...a);
      continue;
    }
    if (/^מע"?מ(?=[\s:\-\d]|$)/.test(line) && !/כולל|לא|ללא/.test(line)) continue; // a VAT amount line
    if (/(אחריות|תוקף|תנאי\s*תשלום|משך|החרגות)/.test(line)) continue;

    const amounts = amountsInLine(line);
    if (!amounts.length) continue;
    const desc = line.replace(NUM, " ").replace(/[₪]|ש"?ח|שקל(?:ים)?|NIS/gi, " ").replace(/[-:|•*()\[\]]/g, " ").replace(/\s+/g, " ").trim();
    if (!/[\u05d0-\u05ea]{2,}|[A-Za-z]{3,}/.test(desc)) continue;
    const key = KEY_PATTERNS.find(([re]) => re.test(desc))?.[1] ?? null;
    items.push({ description: desc, boqKey: key, totalAgorot: amounts[amounts.length - 1] });
  }

  let vat: ParsedDocument["vat"] = vatExcl && !vatIncl ? "excluded" : vatIncl && !vatExcl ? "included" : "unspecified";
  const sum = items.reduce((s, i) => s + i.totalAgorot, 0);
  if (statedTotal !== null && sum > 0) {
    const close = (a: number, b: number) => Math.abs(a - b) <= Math.max(100, b * 0.01);
    if (close(statedTotal, sum)) { /* consistent */ }
    else if (close(statedTotal, Math.round(sum * (1 + rate)))) { if (vat === "unspecified") vat = "excluded"; warnings.push('הסה"כ שצוין גבוה מסכום השורות בדיוק במע"מ — כנראה השורות הן ללא מע"מ והסה"כ כולל. יש לוודא.'); }
    else warnings.push(`סכום השורות שזוהו שונה מהסה"כ שצוין במסמך. ייתכן ששורות לא זוהו או זוהו בטעות — יש לבדוק ידנית.`);
  }
  if (!items.length) warnings.push("לא זוהו שורות מחיר. אפשר להדביק או לתקן את הטקסט בשורות מהצורה: תיאור – סכום.");
  if (items.some((i) => !i.boqKey)) warnings.push("חלק מהשורות לא מופו לסעיף בכתב הכמויות ויופיעו כפריטים נוספים.");
  if (vat === "unspecified" && items.length) warnings.push('לא זוהה אם המחירים כוללים מע"מ — יש לברר, ובהשוואה ההצעה תחושב ללא מע"מ.');
  return { items, vat, warrantyMonths, durationDays, paymentTerms, validUntil, exclusions, statedTotalAgorot: statedTotal, warnings };
}
