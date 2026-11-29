import { addVat, ils, type Agorot } from "./money";
import { FINISH_MULT, priceByKey } from "./prices";
import { round, withWaste } from "./geometry";
import type { BoqItem, FinishLevel, RoomSnapshot, WorkCategory } from "./schemas";

export const WET_ROOMS = ["bathroom", "toilet"] as const;
const isWet = (s: RoomSnapshot) => (WET_ROOMS as readonly string[]).includes(s.type);

type Draft = {
  key: string; description?: string; quantity: number; source: BoqItem["quantitySource"]; confidence: BoqItem["confidence"];
  verification: BoqItem["verification"]; notes?: string; roomIds: string[]; wastePct?: number;
};

function build(d: Draft, finish: FinishLevel, idSeed: string): BoqItem {
  const p = priceByKey(d.key);
  const m = FINISH_MULT[finish];
  const wastePct = d.wastePct ?? p.wastePct;
  const mulL = (r: [number, number]): [number, number] => [ils(r[0] * m.labor), ils(r[1] * m.labor)];
  const mulM = (r: [number, number]): [number, number] => [ils(r[0] * m.material), ils(r[1] * m.material)];
  return {
    id: `boq-${idSeed}-${d.key}`, key: d.key, category: p.category, description: d.description ?? p.description, unit: p.unit,
    quantity: round(d.quantity, 2),
    materialQuantity: p.material ? round(withWaste(d.quantity, wastePct), 2) : null,
    wastePct, laborUnit: mulL(p.labor), materialUnit: p.material ? mulM(p.material) : null,
    quantitySource: d.source, confidence: d.confidence, verification: d.verification, notes: d.notes ?? "", roomIds: d.roomIds,
  };
}

/** Item cost range (agorot, ex-VAT). Labor uses net quantity; materials use quantity incl. waste. */
export function itemRange(i: BoqItem): { min: Agorot; max: Agorot; mid: Agorot } {
  const matQ = i.materialQuantity ?? 0;
  const min = Math.round(i.quantity * i.laborUnit[0] + (i.materialUnit ? matQ * i.materialUnit[0] : 0));
  const max = Math.round(i.quantity * i.laborUnit[1] + (i.materialUnit ? matQ * i.materialUnit[1] : 0));
  return { min, max, mid: Math.round((min + max) / 2) };
}

export function boqTotals(items: BoqItem[], vatRate?: number) {
  let min = 0, max = 0, mid = 0;
  for (const i of items) { const r = itemRange(i); min += r.min; max += r.max; mid += r.mid; }
  return { min, max, mid, minInclVat: addVat(min, vatRate), maxInclVat: addVat(max, vatRate), midInclVat: addVat(mid, vatRate) };
}

export const SCOPE_EXPANSION: Record<"complete", WorkCategory[]> = { complete: ["demolition", "waste_removal", "flooring", "plaster", "painting", "plumbing", "electrical", "waterproofing", "drywall"] };

/**
 * Deterministic preliminary BOQ from verified measurement snapshots + scope + finish.
 * - Quantities come from measurements; plumbing/electrical/kitchen/carpentry are LUMP SUMS requiring user confirmation.
 * - Waste allowance applies to materials only.
 * - Unverified rooms lower confidence and require confirmation.
 */
export function generateBoq(snapshots: RoomSnapshot[], scopeIn: WorkCategory[], finish: FinishLevel, seed = "p"): BoqItem[] {
  const scope = new Set<WorkCategory>();
  for (const s of scopeIn) { if (s === "complete") SCOPE_EXPANSION.complete.forEach((c) => scope.add(c)); else scope.add(s); }
  const items: BoqItem[] = [];
  const add = (d: Draft) => items.push(build(d, finish, seed));
  const ids = (xs: RoomSnapshot[]) => xs.map((s) => s.roomId);
  const sumBy = (xs: RoomSnapshot[], f: (s: RoomSnapshot) => number) => xs.reduce((a, s) => a + f(s), 0);
  const allVerified = snapshots.every((s) => s.verification === "verified");
  const wet = snapshots.filter(isWet);
  const dry = snapshots.filter((s) => !isWet(s));
  const worstConf: BoqItem["confidence"] = allVerified ? "high" : "low";
  const worstVer: BoqItem["verification"] = allVerified ? "auto" : "needs_confirmation";
  const unverifiedNote = allVerified ? "" : "חלק מהמידות טרם אומתו — נדרש אישור.";

  if (scope.has("demolition")) {
    const wetFloor = sumBy(wet, (s) => s.areaSqm), wetWalls = sumBy(wet, (s) => s.netWallSqm);
    const dryFloor = sumBy(dry, (s) => s.areaSqm);
    const q = wetFloor + wetWalls + (scope.has("flooring") ? dryFloor : 0);
    if (q > 0) add({ key: "demolition", quantity: q, source: "derived", confidence: worstConf, verification: worstVer, roomIds: ids(snapshots), notes: `שטח רצפה + קירות רטובים לפירוק. ${unverifiedNote}`.trim() });
  }
  if (scope.has("waste_removal")) add({ key: "waste_removal", quantity: 1, source: "lump_estimate", confidence: "medium", verification: "needs_confirmation", roomIds: ids(snapshots), notes: "מספר הובלות תלוי בהיקף הפירוק בפועל." });
  if (scope.has("waterproofing")) {
    const w = wet.length ? wet : snapshots;
    const q = sumBy(w, (s) => s.areaSqm + s.perimeterM * 0.3);
    if (q > 0) add({ key: "waterproofing", quantity: q, source: "derived", confidence: worstConf, verification: worstVer, roomIds: ids(w), notes: "שטח רצפה + שוליים בגובה 30 ס״מ. איטום מצריך בדיקת הצפה ואחריות בכתב." });
  }
  if (scope.has("plumbing")) add({ key: "plumbing", quantity: Math.max(1, wet.length || 1), source: "lump_estimate", confidence: "low", verification: "needs_confirmation", roomIds: ids(wet.length ? wet : snapshots), notes: "לא ניתן לחשב כמויות אינסטלציה ללא תכנית אינסטלציה/בדיקה באתר. פאושלי להערכה בלבד." });
  if (scope.has("electrical")) add({ key: "electrical", quantity: 1, source: "lump_estimate", confidence: "low", verification: "needs_confirmation", roomIds: ids(snapshots), notes: "כמות נקודות חשמל לא ידועה. פאושלי להערכה בלבד — נדרש אישור משתמש/חשמלאי." });
  if (scope.has("flooring")) {
    const q = sumBy(snapshots, (s) => s.areaSqm);
    add({ key: "floor_tiling", quantity: q, source: "measured", confidence: worstConf, verification: worstVer, roomIds: ids(snapshots), notes: `חומר כולל תוספת פחת 10% (לא על העבודה). ${unverifiedNote}`.trim() });
  }
  if (scope.has("bathroom")) {
    const w = wet.length ? wet : snapshots;
    add({ key: "wall_tiling", quantity: sumBy(w, (s) => s.netWallSqm), source: "derived", confidence: worstConf, verification: worstVer, roomIds: ids(w), notes: `שטח קירות נטו (ברוטו פחות פתחים), חיפוי עד התקרה. חומר כולל פחת 10%. ${unverifiedNote}`.trim() });
    add({ key: "fixtures", quantity: Math.max(1, wet.filter((s) => s.type === "bathroom").length), source: "lump_estimate", confidence: "medium", verification: "needs_confirmation", roomIds: ids(w), notes: "סט כלים סניטריים לפי רמת גימור. דגמים ייקבעו עם בעל המקצוע." });
    add({ key: "vanity", quantity: Math.max(1, wet.filter((s) => s.type === "bathroom").length), source: "lump_estimate", confidence: "medium", verification: "needs_confirmation", roomIds: ids(w), notes: "ארון אמבטיה סטנדרטי." });
  }
  if (scope.has("plaster")) {
    const q = sumBy(snapshots, (s) => s.netWallSqm);
    add({ key: "plaster", quantity: q, source: "derived", confidence: worstConf, verification: worstVer, roomIds: ids(snapshots), notes: "שטח קירות נטו." });
  }
  if (scope.has("painting")) {
    const wetCeil = sumBy(wet, (s) => s.areaSqm);
    if (wetCeil > 0) add({ key: "ceiling_paint", quantity: wetCeil, source: "derived", confidence: worstConf, verification: worstVer, roomIds: ids(wet), notes: "תקרה בחדרים רטובים." });
    const dryWalls = sumBy(dry, (s) => s.netWallSqm + s.areaSqm);
    if (dryWalls > 0) add({ key: "wall_paint", quantity: dryWalls, source: "derived", confidence: worstConf, verification: worstVer, roomIds: ids(dry), notes: "קירות נטו + תקרה." });
  }
  if (scope.has("drywall")) add({ key: "drywall", quantity: sumBy(snapshots, (s) => s.areaSqm), source: "derived", confidence: worstConf, verification: worstVer, roomIds: ids(snapshots), notes: "הנחה: תקרת גבס על כל שטח הרצפה." });
  if (scope.has("kitchen")) add({ key: "kitchen", quantity: 1, source: "lump_estimate", confidence: "low", verification: "needs_confirmation", roomIds: ids(snapshots.filter((s) => s.type === "kitchen")), notes: "פאושלי — נדרשת תכנית מטבח." });
  if (scope.has("carpentry") && !scope.has("bathroom")) add({ key: "carpentry", quantity: 1, source: "lump_estimate", confidence: "low", verification: "needs_confirmation", roomIds: ids(snapshots), notes: "פאושלי — נדרש תכנון." });
  if (scope.has("doors_windows")) {
    const q = sumBy(snapshots, (s) => s.openings.length);
    if (q > 0) add({ key: "door_window", quantity: q, source: "measured", confidence: worstConf, verification: worstVer, roomIds: ids(snapshots), notes: "לפי הפתחים שהוגדרו בחדרים." });
  }
  return items;
}

export const needsConfirmation = (items: BoqItem[]) => items.filter((i) => i.verification === "needs_confirmation");
export const confirmAll = (items: BoqItem[]): BoqItem[] => items.map((i) => (i.verification === "needs_confirmation" ? { ...i, verification: "confirmed" } : i));

export function moveItem<T>(arr: T[], from: number, to: number): T[] {
  if (to < 0 || to >= arr.length || from === to) return arr;
  const c = arr.slice(); const [x] = c.splice(from, 1); c.splice(to, 0, x); return c;
}
