import { describe, it, expect } from "vitest";
import { createDemoProperty } from "@/lib/demo-data";
import { furnishHome, furnitureFor, openingsFor } from "@/lib/furnish";
import type { Room } from "@/lib/schemas";

const room = (id: string, type: Room["type"], x0: number, y0: number, x1: number, y1: number): Room => ({
  id, propertyId: "p", name: id, type, polygon: [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }],
  lengthM: 4, widthM: 4, areaSqm: (x1 - x0) * 10 * (y1 - y0) * 10, perimeterM: 16, ceilingHeightM: 2.6, openings: [], infrastructureNotes: "", photos: [], history: [], verification: "ai_candidate",
});
const plan = { widthM: 10, heightM: 10 };

describe("furnish", () => {
  it("puts one door between two rooms sharing a wall and windows on outer walls", () => {
    const rooms = [room("a", "bedroom", 0, 0, 0.4, 0.5), room("b", "living", 0.4, 0, 0.9, 0.5)];
    const o = openingsFor(rooms, plan);
    expect(o.filter((x) => x.kind === "door" && Math.abs(x.x - 4) < 0.2)).toHaveLength(1);
    expect(o.some((x) => x.kind === "window")).toBe(true);
  });
  it("adds no inner door for rooms that only touch at a corner", () => {
    const o = openingsFor([room("a", "bedroom", 0, 0, 0.4, 0.4), room("b", "living", 0.4, 0.4, 0.9, 0.9)], plan);
    expect(o.filter((x) => x.kind === "door" && x.widthM === 0.9)).toHaveLength(0);
  });
  it("furnishes rooms by type and keeps items inside the room", () => {
    const bed = furnitureFor(room("a", "bedroom", 0, 0, 0.4, 0.4), plan);
    expect(bed.some((f) => f.kind === "bed")).toBe(true);
    for (const f of bed) { expect(f.x - f.w / 2).toBeGreaterThanOrEqual(-0.001); expect(f.x + f.w / 2).toBeLessThanOrEqual(4.001); }
    expect(furnitureFor(room("h", "hallway", 0, 0, 0.4, 0.4), plan)).toHaveLength(0);
  });
  it("works on the demo property", () => {
    const p = createDemoProperty();
    const r = furnishHome(p.rooms, p.plan);
    expect(r.furniture.length).toBeGreaterThan(5);
    expect(r.openings.some((x) => x.kind === "door")).toBe(true);
  });
});
