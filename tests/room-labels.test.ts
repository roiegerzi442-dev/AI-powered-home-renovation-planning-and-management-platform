import { describe, expect, it } from "vitest";
import { groupPhrases, labelCandidates, matchRoomText } from "@/lib/extract/room-labels";

const sq = (x: number, y: number, s = 0.4) => [{ x, y }, { x: x + s, y }, { x: x + s, y: y + s }, { x, y: y + s }];
describe("room label matching", () => {
  it("recognises Hebrew and English names, ignores noise and dimensions", () => {
    expect(matchRoomText("KITCHEN")?.def.name).toBe("מטבח");
    expect(matchRoomText("Kitchn")?.def.name).toBe("מטבח");
    expect(matchRoomText("מטבח")?.def.name).toBe("מטבח");
    expect(matchRoomText("garage")?.def.name).toBe("מוסך");
    expect(matchRoomText("חדר שינה")?.def.type).toBe("bedroom");
    expect(matchRoomText("living room")?.def.type).toBe("living");
    expect(matchRoomText("WC")?.def.type).toBe("toilet");
    expect(matchRoomText("3.20")).toBeNull();
    expect(matchRoomText("xqzv")).toBeNull();
    expect(matchRoomText("bed")?.def.type).toBe("bedroom");
    expect(matchRoomText("DINING")?.def.name).toBe("פינת אוכל");
    expect(matchRoomText("GREAT RM.")?.def.type).toBe("living");
    expect(matchRoomText("BDRM. #2")?.def.type).toBe("bedroom");
    expect(matchRoomText("MASTER SUITE")?.def.type).toBe("bedroom");
    expect(matchRoomText("GARAGE 23'6 X 23'")?.def.name).toBe("מוסך");
    expect(matchRoomText("WIC")?.def.name).toBe("חדר ארונות");
    expect(matchRoomText("PANTRY")?.def.name).toBe("מזווה");
    expect(matchRoomText("MAIN LEVEL FLOOR PLAN")).toBeNull();
    expect(matchRoomText("Total Area = 1350 sq ft")).toBeNull();
  });
  it("merges adjacent words into phrases (Hebrew right-to-left)", () => {
    const ps = groupPhrases([{ text: "שינה", x0: 100, y0: 100, x1: 160, y1: 120 }, { text: "חדר", x0: 170, y0: 100, x1: 210, y1: 120 }], 1000, 1000);
    expect(ps.some((p) => p.text === "חדר שינה")).toBe(true);
  });
  it("names candidates by the text inside them and numbers duplicates; unlabeled rooms keep their placeholder", () => {
    const cands = [
      { name: "חדר 1 (מועמד)", type: "other" as const, polygon: sq(0, 0) },
      { name: "חדר 2 (מועמד)", type: "other" as const, polygon: sq(0.5, 0) },
      { name: "חדר 3 (מועמד)", type: "other" as const, polygon: sq(0, 0.5) },
      { name: "חדר 4 (מועמד)", type: "other" as const, polygon: sq(0.5, 0.5) }];
    const r = labelCandidates(cands, [{ text: "bedroom", cx: 0.2, cy: 0.2 }, { text: "חדר שינה", cx: 0.7, cy: 0.2 }, { text: "Kitchen", cx: 0.2, cy: 0.7 }]);
    expect(r.named).toBe(3);
    expect(r.candidates.map((c) => c.name)).toEqual(["חדר שינה 1", "חדר שינה 2", "מטבח", "חדר 4 (מועמד)"]);
    expect(r.candidates[2].type).toBe("kitchen");
  });
});
