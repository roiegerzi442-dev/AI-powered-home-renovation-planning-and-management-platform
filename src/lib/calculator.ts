import { addVat, ils, type Agorot } from "./money";
import { FINISH_MULT, PRICE_BOOK, REGIONS, priceByKey } from "./prices";
import { withWaste } from "./geometry";
import type { FinishLevel, RoomType, WorkCategory } from "./schemas";

/** Quantity factors per m² of FLOOR area (illustrative assumptions) or fixed lumps. */
const RECIPES: Partial<Record<WorkCategory, { key: string; perSqm?: number; lump?: number }[]>> = {
  flooring: [{ key: "floor_tiling", perSqm: 1 }],
  painting: [{ key: "wall_paint", perSqm: 3.8 }],
  plaster: [{ key: "plaster", perSqm: 2.8 }],
  demolition: [{ key: "demolition", perSqm: 1.5 }],
  drywall: [{ key: "drywall", perSqm: 1 }],
  waterproofing: [{ key: "waterproofing", perSqm: 1.5 }],
  waste_removal: [{ key: "waste_removal", lump: 1 }],
  plumbing: [{ key: "plumbing", lump: 1 }],
  electrical: [{ key: "electrical", lump: 1 }],
  carpentry: [{ key: "carpentry", lump: 1 }],
  kitchen: [{ key: "kitchen", lump: 1 }],
  doors_windows: [{ key: "door_window", lump: 2 }],
  bathroom: [{ key: "floor_tiling", perSqm: 1 }, { key: "wall_tiling", perSqm: 4 }, { key: "waterproofing", perSqm: 1.5 }, { key: "fixtures", lump: 1 }, { key: "vanity", lump: 1 }],
};
const COMPLETE: WorkCategory[] = ["demolition", "waste_removal", "flooring", "plaster", "painting", "plumbing", "electrical", "waterproofing"];
/** Lump items scale with room size relative to a reference room (clamped) — illustrative. */
const lumpScale = (areaSqm: number) => Math.min(2, Math.max(0.6, areaSqm / 6));

export type CalcInput = { roomType: RoomType; areaSqm: number; category: WorkCategory; finish: FinishLevel; regionId: string; budgetAgorot?: number; extraAllowancePct?: number };
export type CalcLevel = { labor: Agorot; material: Agorot; min: Agorot; max: Agorot; mid: Agorot };
export type CalcResult = {
  levels: Record<FinishLevel, CalcLevel>; allowance: Agorot; totalMin: Agorot; totalMax: Agorot; totalMidInclVat: Agorot;
  budgetStatus: "none" | "within" | "over"; assumptions: string[];
};

export function calculateRenovation(inp: CalcInput): CalcResult {
  const region = REGIONS.find((r) => r.id === inp.regionId)?.mult ?? 1;
  const cats = inp.category === "complete" ? COMPLETE : [inp.category];
  const parts = cats.flatMap((c) => RECIPES[c] ?? []);
  const level = (f: FinishLevel): CalcLevel => {
    const m = FINISH_MULT[f];
    let lMin = 0, lMax = 0, mMin = 0, mMax = 0;
    for (const p of parts) {
      const e = priceByKey(p.key);
      const q = p.perSqm ? inp.areaSqm * p.perSqm : (p.lump ?? 1) * (e.lump ? lumpScale(inp.areaSqm) : 1);
      const qm = withWaste(q, e.wastePct);
      lMin += q * e.labor[0] * m.labor; lMax += q * e.labor[1] * m.labor;
      if (e.material) { mMin += qm * e.material[0] * m.material; mMax += qm * e.material[1] * m.material; }
    }
    const labor = ils(((lMin + lMax) / 2) * region), material = ils(((mMin + mMax) / 2) * region);
    return { labor, material, min: ils((lMin + mMin) * region), max: ils((lMax + mMax) * region), mid: labor + material };
  };
  const levels = { economy: level("economy"), standard: level("standard"), premium: level("premium") };
  const sel = levels[inp.finish];
  const allowancePct = inp.extraAllowancePct ?? 0.1;
  const allowance = Math.round(sel.mid * allowancePct);
  const totalMin = sel.min + Math.round(sel.min * allowancePct), totalMax = sel.max + Math.round(sel.max * allowancePct);
  const midIncl = addVat(sel.mid + allowance);
  return {
    levels, allowance, totalMin, totalMax, totalMidInclVat: midIncl,
    budgetStatus: inp.budgetAgorot === undefined ? "none" : midIncl <= inp.budgetAgorot ? "within" : "over",
    assumptions: ["נתוני מחיר להמחשה בלבד — אינם מחירי שוק מאומתים.", "מחירים ללא מע״מ בטווחים; סך משוער כולל מע״מ.", `תוספת בלת״מ ${(allowancePct * 100).toFixed(0)}%.`, "אינסטלציה/חשמל/מטבח הם סכומים פאושליים משוערים."],
  };
}
export const CALC_CATEGORIES = Object.keys(RECIPES).concat("complete") as WorkCategory[];
export { PRICE_BOOK };
