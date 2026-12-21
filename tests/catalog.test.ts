import { describe, expect, it } from "vitest";
import { priceGeneratedBoq, exVatRange, isEstimable, phoneHref, priceFromRow, priceToBoqItem, professionalFromRow, REGISTRY_SOURCE_URL, safeSearch, type PriceRow } from "@/lib/catalog";
import { generateBoq, itemRange } from "@/lib/boq";
import { calculateRenovation } from "@/lib/calculator";
import { createDemoProperty, snapshotRoom } from "@/lib/demo-data";

const row = (o: Partial<PriceRow> = {}): PriceRow => ({ id: "W0001", category: "ריצוף", name: "ריצוף", unit: 'מ"ר', min_agorot: 11800, max_agorot: 23600, mid_agorot: 17700, vat: "included", notes: "כולל פינוי", source_url: "https://x", reviewed_on: "2026-12-15", status: "public_list", status_note: "", ...o });

describe("catalog price list", () => {
  it("strips VAT from VAT-inclusive prices (integer agorot)", () => {
    const r = exVatRange(priceFromRow(row()))!;
    expect(r).toEqual({ min: 10000, max: 20000, mid: 15000 });
    expect(Number.isInteger(r.mid)).toBe(true);
  });
  it("keeps ex-VAT and unknown-VAT prices as-is", () => {
    expect(exVatRange(priceFromRow(row({ vat: "excluded" })))!.min).toBe(11800);
    expect(exVatRange(priceFromRow(row({ vat: "unknown" })))!.max).toBe(23600);
  });
  it("never treats a missing price as zero cost", () => {
    const p = priceFromRow(row({ status: "missing", min_agorot: null, max_agorot: null, mid_agorot: null }));
    expect(isEstimable(p)).toBe(false);
    expect(exVatRange(p)).toBeNull();
    expect(priceToBoqItem(p, "s")).toBeNull();
  });
  it("builds an unconfirmed, low-confidence BOQ line with no waste and a range matching the list", () => {
    const it = priceToBoqItem(priceFromRow(row({ vat: "excluded" })), "s", ["r1"])!;
    expect(it).toMatchObject({ key: "W0001", wastePct: 0, materialUnit: null, verification: "needs_confirmation", confidence: "low", roomIds: ["r1"] });
    expect(itemRange(it)).toMatchObject({ min: 11800, max: 23600 });
  });
  it("flags unclear VAT in the BOQ note", () => {
    expect(priceToBoqItem(priceFromRow(row({ vat: "mixed" })), "s")!.notes).toContain("מע״מ");
  });
});

describe("professionals", () => {
  it("falls back to the registry source for registry rows and keeps unverified origin", () => {
    const p = professionalFromRow({ id: "REG-1", name: "א", trade: "שיפוצים", work_types: null, phone: null, service_area: null, source_url: null, listed_on: null, origin: "registry", registry_codes: "100", registry_city: "נצרת" });
    expect(p.sourceUrl).toBe(REGISTRY_SOURCE_URL);
    expect(p.phone).toBe("");
  });
  it("only builds tel: links for phone-like values", () => {
    expect(phoneHref("0526554049")).toBe("tel:0526554049");
    expect(phoneHref("03-556-6292")).toBe("tel:035566292");
    expect(phoneHref("javascript:alert(1)")).toBe("");
    expect(phoneHref("")).toBe("");
  });
  it("sanitises search text used in PostgREST filters", () => {
    expect(safeSearch(" a,b(c)%_* ")).toBe("a b c");
  });
});

it("uses national pricing only when scope, unit, VAT and price match", () => {
  const price = priceFromRow(row({ id: "RBM-053", unit: "למ״ר" }));
  const generated = generateBoq([snapshotRoom(createDemoProperty().rooms[0])], ["drywall"], "standard");
  const [line] = priceGeneratedBoq(generated, [price]);
  expect(line).toMatchObject({ key: "drywall", laborUnit: [10000, 20000], wastePct: 0, materialUnit: null });
  expect(line.notes).toContain("RBM-053");
  for (const invalid of [{ ...price, unit: "לחדר" }, { ...price, vat: "unknown" as const }, { ...price, minAgorot: null }]) {
    const [fallback] = priceGeneratedBoq(generated, [invalid]);
    expect(fallback.laborUnit).toEqual(generated[0].laborUnit);
    expect(fallback.notes).toContain("דמו");
  }
  const input = { category: "drywall", finish: "standard", areaSqm: 10, roomType: "living", regionId: "center" } as const;
  expect(calculateRenovation(input, [price])).toMatchObject({ catalogUsed: true, totalMin: 110000, totalMax: 220000 });
});
