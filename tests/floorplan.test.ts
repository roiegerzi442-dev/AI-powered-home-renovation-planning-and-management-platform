import { describe, expect, it } from "vitest";
import { buildAnalysis, detectionResponseSchema } from "@/lib/ai/floorplan";

const sq = [{ x: 0.1, y: 0.1 }, { x: 0.5, y: 0.1 }, { x: 0.5, y: 0.6 }, { x: 0.1, y: 0.6 }];
const bowtie = [{ x: 0.1, y: 0.1 }, { x: 0.5, y: 0.5 }, { x: 0.5, y: 0.1 }, { x: 0.1, y: 0.5 }];

describe("floor-plan detection mapping", () => {
  it("derives height from user width + image aspect, never invents scale", () => {
    const a = buildAnalysis({ imageWidthPx: 1000, imageHeightPx: 500, rooms: [{ polygon: sq, areaFraction: 0.2 }] }, 12);
    expect(a.widthM).toBe(12); expect(a.heightM).toBe(6);
    expect(a.candidates).toHaveLength(1); expect(a.simulated).toBe(false);
  });
  it("requires a positive calibrated width", () => {
    expect(() => buildAnalysis({ imageWidthPx: 10, imageHeightPx: 10, rooms: [] }, 0)).toThrow();
  });
  it("drops self-intersecting shapes and counts them", () => {
    const a = buildAnalysis({ imageWidthPx: 100, imageHeightPx: 100, rooms: [{ polygon: bowtie, areaFraction: 0.1 }, { polygon: sq, areaFraction: 0.2 }] }, 10);
    expect(a.candidates).toHaveLength(1); expect(a.skipped).toBe(1);
  });
  it("keeps passages as separate hallway candidates, numbered apart from rooms", () => {
    const a = buildAnalysis({ imageWidthPx: 100, imageHeightPx: 100, rooms: [{ polygon: sq, areaFraction: 0.2 }, { polygon: sq, areaFraction: 0.1, kind: "passage" }, { polygon: sq, areaFraction: 0.2, kind: "room" }] }, 10);
    expect(a.candidates.map((c) => [c.name, c.type])).toEqual([["חדר 1 (מועמד)", "other"], ["חלל מעבר 1 (מועמד)", "hallway"], ["חדר 2 (מועמד)", "other"]]);
  });
  it("rejects out-of-range service output", () => {
    expect(detectionResponseSchema.safeParse({ imageWidthPx: 1, imageHeightPx: 1, rooms: [{ polygon: [{ x: 2, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 1 }], areaFraction: 0.1 }] }).success).toBe(false);
  });
});
