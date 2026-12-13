import { describe, expect, it } from "vitest";
import { grossWallAreaSqm, metricsFromPolygon, netWallAreaSqm, polygonAreaSqm, polygonPerimeterM, rectAreaSqm, validatePolygon, withWaste, fromMeters } from "@/lib/geometry";
import { addVat, ils, stripVat, formatILS } from "@/lib/money";
import { createDemoProperty } from "@/lib/demo-data";

describe("geometry", () => {
  it("rectangular floor area = length × width", () => expect(rectAreaSqm(3, 2)).toBe(6));
  it("irregular (L-shaped) polygon area via shoelace", () => {
    const L = [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 2 }, { x: 2, y: 2 }, { x: 2, y: 4 }, { x: 0, y: 4 }];
    expect(polygonAreaSqm(L)).toBe(12);
    expect(polygonPerimeterM(L)).toBe(16);
  });
  it("gross and net wall area with opening deductions", () => {
    const gross = grossWallAreaSqm(10, 2.7);
    expect(gross).toBeCloseTo(27);
    const openings = [{ id: "d", kind: "door" as const, widthM: 0.8, heightM: 2.1 }, { id: "w", kind: "window" as const, widthM: 0.6, heightM: 0.6 }];
    expect(netWallAreaSqm(gross, openings)).toBeCloseTo(24.96);
    expect(netWallAreaSqm(1, openings)).toBe(0);
  });
  it("waste applies to quantity multiplicatively", () => expect(withWaste(6, 0.1)).toBeCloseTo(6.6));
  it("detects self-intersecting polygons and degenerate shapes", () => {
    expect(validatePolygon([{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 1, y: 0 }, { x: 0, y: 1 }]).ok).toBe(false);
    expect(validatePolygon([{ x: 0, y: 0 }, { x: 1, y: 0 }]).ok).toBe(false);
    expect(validatePolygon([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }]).ok).toBe(true);
  });
  it("normalized polygon → metrics", () => {
    const poly = fromMeters([{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 2 }, { x: 0, y: 2 }], 12.5, 10);
    const m = metricsFromPolygon(poly, { widthM: 12.5, heightM: 10 }, 2.7, []);
    expect(m).toMatchObject({ areaSqm: 6, perimeterM: 10, lengthM: 3, widthM: 2, grossWallSqm: 27 });
  });
});

describe("demo property coherence", () => {
  const p = createDemoProperty();
  it("room areas match spec and total 100 m²", () => {
    const by = Object.fromEntries(p.rooms.map((r) => [r.id, r.areaSqm]));
    expect(by).toMatchObject({ "room-living": 28, "room-kitchen": 12, "room-master": 15, "room-bedroom": 12, "room-office": 10, "room-bath": 6, "room-wc": 2, "room-hall": 8, "room-balcony": 7 });
    expect(p.rooms.reduce((s, r) => s + r.areaSqm, 0)).toBe(100);
  });
  it("rooms do not overlap (shared walls only)", () => {
    const bb = p.rooms.map((r) => { const xs = r.polygon.map((q) => q.x), ys = r.polygon.map((q) => q.y); return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]; });
    for (let i = 0; i < bb.length; i++) for (let j = i + 1; j < bb.length; j++) {
      const ox = Math.min(bb[i][1], bb[j][1]) - Math.max(bb[i][0], bb[j][0]), oy = Math.min(bb[i][3], bb[j][3]) - Math.max(bb[i][2], bb[j][2]);
      expect(ox > 1e-9 && oy > 1e-9).toBe(false);
    }
  });
  it("main bathroom: 3×2, 6 m², perimeter 10, ceiling 2.7", () => {
    const b = p.rooms.find((r) => r.id === "room-bath")!;
    expect([b.lengthM, b.widthM, b.areaSqm, b.perimeterM, b.ceilingHeightM]).toEqual([3, 2, 6, 10, 2.7]);
  });
});

describe("money & VAT", () => {
  it("integer agorot, no float drift", () => { expect(ils(0.1) + ils(0.2)).toBe(30); expect(ils(28500)).toBe(2850000); });
  it("VAT add/strip", () => { expect(addVat(ils(28500))).toBe(ils(33630)); expect(stripVat(ils(33630))).toBe(ils(28500)); });
  it("formats ILS", () => expect(formatILS(ils(35000))).toContain("35,000"));
});

import { wallSegments, sunDirection } from "@/lib/house3d";
describe("3D view helpers", () => {
  const sq = (x0: number, x1: number, h: number) => ({ id: `r${x0}`, polygon: [{ x: x0, y: 0 }, { x: x1, y: 0 }, { x: x1, y: 1 }, { x: x0, y: 1 }], ceilingHeightM: h }) as never;
  it("draws a wall shared by two rooms once, with the taller height", () => {
    const segs = wallSegments([sq(0, 0.5, 2.5), sq(0.5, 1, 3)], { widthM: 10, heightM: 8 });
    expect(segs).toHaveLength(7); // 4 + 4 edges, 1 shared
    expect(segs.find((s) => s.x1 === 5 && s.x2 === 5 && s.length === 8)?.heightM).toBe(3);
  });
  it("sun is low at the edges of the day and highest at midday", () => {
    expect(sunDirection(13).y).toBeGreaterThan(sunDirection(7).y);
    expect(sunDirection(13).intensity).toBeGreaterThan(sunDirection(19).intensity);
  });
});
