import { stripVat, DEFAULT_VAT_RATE, type Agorot } from "./money";
import type { BoqItem } from "./schemas";

/** Real price list + professionals directory (Supabase reference tables, see migrations 0007–0009). Pure helpers only. */
export type PriceStatus = "estimate" | "public_list" | "missing";
export type PriceVat = "included" | "excluded" | "mixed" | "unknown";

export type PriceListItem = {
  id: string; category: string; name: string; unit: string;
  minAgorot: Agorot | null; maxAgorot: Agorot | null; midAgorot: Agorot | null;
  vat: PriceVat; notes: string; sourceUrl: string; reviewedOn: string; status: PriceStatus; statusNote: string;
};

export const PRICE_STATUS_LABEL: Record<PriceStatus, string> = { estimate: "הערכה (לא מחיר עסקה)", public_list: "מחירון פומבי – לא אומת", missing: "חסר מחיר" };
export const VAT_LABEL: Record<PriceVat, string> = { included: "כולל מע״מ", excluded: "ללא מע״מ", mixed: "מע״מ מעורב", unknown: "מע״מ לא ידוע" };
export const REAL_PRICES_DISCLAIMER = "המחירים לקוחים ממחירון עבודות ארצי (הערכות ומחירונים פומביים). הם אינם מחירי עסקה ואינם מאומתים עצמאית. יש לקבל הצעות מחיר מבעלי מקצוע.";

export type PriceRow = {
  id: string; category: string; name: string; unit: string; min_agorot: number | null; max_agorot: number | null; mid_agorot: number | null;
  vat: PriceVat; notes: string | null; source_url: string | null; reviewed_on: string | null; status: PriceStatus; status_note: string | null;
};
export const priceFromRow = (r: PriceRow): PriceListItem => ({
  id: r.id, category: r.category, name: r.name, unit: r.unit, minAgorot: r.min_agorot, maxAgorot: r.max_agorot, midAgorot: r.mid_agorot,
  vat: r.vat, notes: r.notes ?? "", sourceUrl: r.source_url ?? "", reviewedOn: r.reviewed_on ?? "", status: r.status, statusNote: r.status_note ?? "",
});

/** Items without a price must never be used in an estimate (they would silently count as zero). */
export const isEstimable = (p: PriceListItem): boolean => p.status !== "missing" && p.minAgorot !== null && p.maxAgorot !== null;

/** BOQ totals are ex-VAT: prices stated "including VAT" are stripped. Unknown/mixed VAT is kept as-is and flagged. */
export function exVatRange(p: PriceListItem, rate = DEFAULT_VAT_RATE): { min: Agorot; max: Agorot; mid: Agorot } | null {
  if (!isEstimable(p)) return null;
  const f = (a: Agorot) => (p.vat === "included" ? stripVat(a, rate) : a);
  const min = f(p.minAgorot as number), max = f(p.maxAgorot as number);
  return { min, max, mid: Math.round((min + max) / 2) };
}

/** A catalog entry as a BOQ line. The list does not split labor/material, so the all-in range sits in laborUnit and no separate waste is added. */
export function priceToBoqItem(p: PriceListItem, idSeed: string, roomIds: string[] = [], rate = DEFAULT_VAT_RATE): BoqItem | null {
  const r = exVatRange(p, rate);
  if (!r) return null;
  const vatNote = p.vat === "included" ? "המחיר במחירון כולל מע״מ והופחת לאומדן ללא מע״מ." : p.vat === "excluded" ? "" : "מצב המע״מ במחירון לא ברור — יש לוודא.";
  const note = [`מחירון ארצי (${PRICE_STATUS_LABEL[p.status]}), מחיר כולל עבודה וחומר ללא פחת נפרד.`, vatNote, p.notes].filter(Boolean).join(" ");
  return {
    id: `boq-${idSeed}-${p.id}`, key: p.id, category: p.category, description: p.name, unit: p.unit, quantity: 1, materialQuantity: null, wastePct: 0,
    laborUnit: [r.min, r.max], materialUnit: null, quantitySource: "user", confidence: "low", verification: "needs_confirmation",
    notes: `${note} נוסף ידנית — יש להזין כמות ולאשר.`, roomIds,
  };
}

export type Professional = {
  id: string; name: string; trade: string; workTypes: string; phone: string; serviceArea: string; sourceUrl: string; listedOn: string;
  origin: "listed" | "registry"; registryCodes: string; registryCity: string;
};
export type ProfessionalRow = {
  id: string; name: string; trade: string; work_types: string | null; phone: string | null; service_area: string | null; source_url: string | null; listed_on: string | null;
  origin: "listed" | "registry"; registry_codes: string | null; registry_city: string | null;
};
export const REGISTRY_SOURCE_URL = "https://data.gov.il/he/datasets/ministry_of_housing/pinkashakablanim/4eb61bd6-18cf-4e7c-9f9c-e166dfa0a2d8";
export const professionalFromRow = (r: ProfessionalRow): Professional => ({
  id: r.id, name: r.name, trade: r.trade, workTypes: r.work_types ?? "", phone: r.phone ?? "", serviceArea: r.service_area ?? "",
  sourceUrl: r.source_url ?? (r.origin === "registry" ? REGISTRY_SOURCE_URL : ""), listedOn: r.listed_on ?? "", origin: r.origin, registryCodes: r.registry_codes ?? "", registryCity: r.registry_city ?? "",
});
export const PROFESSIONAL_ORIGIN_LABEL: Record<Professional["origin"], string> = { listed: "פרסום עסקי – טלפון לא נבדק", registry: "פנקס הקבלנים – טלפון ועבודות לא אומתו" };
export const PROFESSIONALS_DISCLAIMER = "הרשימה אינה המלצה ואינה מדורגת לפי מחיר או תשלום. רשומות מפנקס הקבלנים כוללות שם בלבד; טלפונים מפרסומים עסקיים לא נבדקו. יש לוודא רישיון, ביטוח וניסיון לפני התקשרות.";

/** Israeli phone → tel: href digits (keeps leading 0). Returns "" for anything that does not look like a phone. */
export const phoneHref = (p: string): string => { const d = p.replace(/[^\d+]/g, ""); return /^\+?\d{7,13}$/.test(d) ? `tel:${d}` : ""; };
/** Escape for PostgREST `or(...)`/ilike filters. */
export const safeSearch = (s: string): string => s.replace(/[%_,()*\\]/g, " ").replace(/\s+/g, " ").trim();

// Match the catalog's scope and unit before using it with an automatically calculated quantity.
const AUTOMATIC_PRICE: Record<string, { id: string; unit: string }> = {
  waste_removal: { id: "RBM-032", unit: "לפינוי" },
  wall_tiling: { id: "RBM-061", unit: "למ״ר" },
  plaster: { id: "RBM-043", unit: "למ״ר" },
  drywall: { id: "RBM-053", unit: "למ״ר" },
  vanity: { id: "RBM-114", unit: "ליחידה" },
  kitchen: { id: "RBM-102", unit: "למטבח" },
};

export function automaticCatalogPrice(key: string, items: readonly PriceListItem[]) {
  const match = AUTOMATIC_PRICE[key];
  const item = match && items.find((p) => p.id === match.id && p.unit === match.unit);
  if (!item || (item.vat !== "included" && item.vat !== "excluded")) return null;
  const range = exVatRange(item);
  return range ? { item, range } : null;
}

export function priceGeneratedBoq(items: BoqItem[], catalog: readonly PriceListItem[]): BoqItem[] {
  return items.map((line) => {
    const match = automaticCatalogPrice(line.key, catalog);
    if (!match) return { ...line, notes: `תמחור להמחשה ממחירון הדמו: אין התאמה מתומחרת לפי ההיקף והיחידה במחירון הארצי. ${line.notes}`.trim() };
    const { item, range } = match;
    return {
      ...line,
      description: item.name,
      unit: item.unit,
      laborUnit: [range.min, range.max],
      materialUnit: null,
      materialQuantity: null,
      wastePct: 0,
      verification: "needs_confirmation",
      notes: `מחירון ארצי (${item.id}), טווח ללא מע״מ וללא פיצול עבודה/חומרים. ${item.notes} יש לאשר התאמה להיקף העבודה.`.trim(),
    };
  });
}
