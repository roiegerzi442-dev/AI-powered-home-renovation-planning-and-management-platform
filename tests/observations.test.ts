import { describe, expect, it } from "vitest";
import { buildObservations, regionOf, sqmBand } from "@/lib/observations";

describe("anonymised observations", () => {
  const base = { city: "פתח תקווה", finish: "standard", totalSqm: 42, date: new Date(Date.UTC(2026, 11, 21)) };
  it("keeps only coarse facts, drops unmatched lines, strips VAT, rounds to 10 ILS and sums per category", () => {
    const o = buildObservations({ ...base, vatIncluded: true, lines: [
      { description: "ריצוף אצל משפחת לוי ברח' הרצל 5", boqKey: "floor_tiling", amountAgorot: 590_000 },
      { description: "ריצוף נוסף", boqKey: "floor_tiling", amountAgorot: 118_000 },
      { description: "משהו אחר", boqKey: null, amountAgorot: 99_999 }] });
    expect(o).toEqual([{ category: "floor_tiling", region: "מרכז", finish: "standard", sqm_band: "20-50", observed_month: "2026-12-01", amount_agorot: 600_000 }]);
    expect(JSON.stringify(o)).not.toMatch(/לוי|הרצל|פתח/);
  });
  it("regions and bands", () => { expect(regionOf("עיר לא ידועה")).toBe("אחר"); expect(sqmBand(19)).toBe("עד 20"); expect(sqmBand(100)).toBe("100+"); });
  it("drops absurdly small amounts", () => { expect(buildObservations({ ...base, vatIncluded: false, lines: [{ description: "x", boqKey: "plumbing", amountAgorot: 500 }] })).toEqual([]); });
});
