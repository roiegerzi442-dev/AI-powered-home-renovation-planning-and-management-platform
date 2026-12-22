import { describe, expect, it } from "vitest";
import { DemoRepository, MemoryStorage } from "@/lib/repository/demo";
import { fromMeters } from "@/lib/geometry";
import { buildQuoteRequestShare, canAccessFile, canAccessProperty } from "@/lib/authz";
import { createDemoQuotes } from "@/lib/demo-data";
import { ils } from "@/lib/money";

const form = { name: "דירה חדשה", address: "רחוב 1", city: "חיפה", type: "apartment" as const, floor: 2, totalAreaSqm: 80, roomsCount: 3, constructionYear: 2005, defaultCeilingHeightM: 2.6 };
const mk = () => new DemoRepository(new MemoryStorage());

describe("property CRUD", () => {
  it("creates, updates, deletes and validates", () => {
    const r = mk();
    const p = r.createProperty(form);
    expect(r.getState().properties).toHaveLength(2);
    expect(r.updateProperty(p.id, { floor: 5 }).floor).toBe(5);
    expect(() => r.updateProperty(p.id, { totalAreaSqm: -1 })).toThrow();
    r.deleteProperty(p.id);
    expect(r.getState().properties).toHaveLength(1);
  });
  it("deleting an uploaded plan removes its rooms and resets the plan but keeps the property and existing projects' snapshots", () => {
    const r = mk();
    const p = r.createProperty(form);
    r.setPlan(p.id, { widthM: 10, heightM: 8, source: "upload", fileName: "x.png", calibrated: true });
    const room = r.addRoom(p.id, { name: "חדר 1 (מועמד)", type: "other", polygon: fromMeters([{ x: 1, y: 1 }, { x: 4, y: 1 }, { x: 4, y: 4 }, { x: 1, y: 4 }], 10, 8), ceilingHeightM: 2.6, verification: "ai_candidate" });
    expect(room.id).toBeTruthy();
    for (const rm of r.getState().properties.find((x) => x.id === p.id)!.rooms) r.deleteRoom(p.id, rm.id);
    r.setPlan(p.id, { widthM: 12.5, heightM: 10, source: "none", calibrated: false });
    const after = r.getState().properties.find((x) => x.id === p.id)!;
    expect(after.rooms).toHaveLength(0);
    expect(after.plan).toEqual({ widthM: 12.5, heightM: 10, source: "none", calibrated: false });
    expect(after.name).toBe("דירה חדשה");
  });
  it("persists across instances (demo persistence)", () => {
    const s = new MemoryStorage();
    new DemoRepository(s).createProperty(form);
    expect(new DemoRepository(s).getState().properties).toHaveLength(2);
  });
});

describe("rooms & snapshots", () => {
  it("room edit recomputes metrics and marks unverified until approved", () => {
    const r = mk();
    const poly = fromMeters([{ x: 8.75, y: 6 }, { x: 11.75, y: 6 }, { x: 11.75, y: 9 }, { x: 8.75, y: 9 }], 12.5, 10);
    const room = r.updateRoom("prop-demo-1", "room-bath", { polygon: poly });
    expect(room.areaSqm).toBe(9); expect(room.verification).toBe("unverified");
    expect(r.updateRoom("prop-demo-1", "room-bath", { verify: true }).verification).toBe("verified");
    expect(() => r.updateRoom("prop-demo-1", "room-bath", { polygon: fromMeters([{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 1, y: 0 }, { x: 0, y: 1 }], 12.5, 10) })).toThrow();
  });
  it("project snapshot is frozen: later room edits don't change historical projects", () => {
    const r = mk();
    const p = r.createProject({ name: "", propertyId: "prop-demo-1", roomIds: ["room-bath"], scope: ["flooring"], notes: "", photos: [], finish: "standard", budgetAgorot: ils(10000), startDate: "", endDate: "" });
    expect(p.snapshot[0]).toMatchObject({ areaSqm: 6, lengthM: 3, widthM: 2, ceilingHeightM: 2.7 });
    r.updateRoom("prop-demo-1", "room-bath", { ceilingHeightM: 3.2 });
    const after = r.getState().projects.find((x) => x.id === p.id)!;
    expect(after.snapshot[0].ceilingHeightM).toBe(2.7);
    expect(after.boq.find((i) => i.key === "floor_tiling")!.quantity).toBe(6);
  });
  it("rejects project without rooms/scope", () => {
    const r = mk();
    expect(() => r.createProject({ name: "", propertyId: "prop-demo-1", roomIds: [], scope: ["flooring"], notes: "", photos: [], finish: "standard", budgetAgorot: 1, startDate: "", endDate: "" })).toThrow();
  });
});

describe("quotes & change orders", () => {
  it("submits and selects quotes, tracks change orders", () => {
    const r = mk();
    const pid = "proj-demo-bathroom";
    const ext = { ...createDemoQuotes()[0], id: "ext-1", source: "external" as const, contractorName: "חיצוני" };
    expect(r.addQuote(pid, ext).quotes).toHaveLength(4);
    expect(r.selectQuote(pid, "ext-1").selectedQuoteId).toBe("ext-1");
    expect(() => r.selectQuote(pid, "nope")).toThrow();
    const p = r.addChangeOrder(pid, "נקודת חשמל נוספת", ils(600));
    r.setChangeOrderStatus(pid, p.changeOrders[0].id, "approved");
    expect(r.getState().projects[0].changeOrders[0].status).toBe("approved");
  });
});

describe("authorization & data isolation (policy layer)", () => {
  it("owners only access own properties/files; contractors only files explicitly shared; admins not private files", () => {
    const own = { ownerId: "u1" };
    expect(canAccessProperty({ id: "u1", role: "owner" }, own)).toBe(true);
    expect(canAccessProperty({ id: "u2", role: "owner" }, own)).toBe(false);
    expect(canAccessProperty({ id: "c1", role: "contractor" }, own)).toBe(false);
    expect(canAccessProperty({ id: "a1", role: "admin" }, own)).toBe(false);
    expect(canAccessFile({ id: "c1", role: "contractor" }, { ownerId: "u1", sharedWith: ["c1"] })).toBe(true);
    expect(canAccessFile({ id: "c2", role: "contractor" }, { ownerId: "u1", sharedWith: ["c1"] })).toBe(false);
  });
  it("quote request share excludes exact address, unapproved photos and unselected rooms", () => {
    const r = mk();
    const prop = r.getState().properties[0], proj = { ...r.getState().projects[0], photos: [{ id: "p1", kind: "current" as const, label: "", dataUrl: "" }, { id: "p2", kind: "current" as const, label: "", dataUrl: "" }] };
    const s = buildQuoteRequestShare(proj, prop, { approvedPhotoIds: ["p1"], shareFloorPlan: false });
    expect(s.area).toBe("תל אביב-יפו"); expect(JSON.stringify(s)).not.toContain("רחוב"); expect(s.photoIds).toEqual(["p1"]); expect(s.rooms).toHaveLength(1); expect(s.floorPlanShared).toBe(false);
  });
});

import { buildRequestPayload } from "@/lib/authz";
describe("marketplace request payload (privacy)", () => {
  it("excludes address, floor plan, unapproved photos and price estimates; includes only selected rooms + BOQ quantities", () => {
    const r = mk();
    const prop = r.getState().properties[0];
    const proj = { ...r.getState().projects[0], photos: [{ id: "a", kind: "current" as const, label: "", dataUrl: "", storagePath: "u/p/a.jpg" }, { id: "b", kind: "current" as const, label: "", dataUrl: "", storagePath: "u/p/b.jpg" }] };
    const payload = buildRequestPayload(proj, prop, ["u/p/a.jpg", "u/p/hacker.jpg"]);
    const json = JSON.stringify(payload);
    expect(payload.area).toBe("תל אביב-יפו");
    expect(json).not.toContain("רחוב"); expect(json).not.toContain("plan"); expect(json).not.toContain("laborUnit");
    expect(payload.photoPaths).toEqual(["u/p/a.jpg"]); // approved AND owned by this project
    expect(payload.rooms).toHaveLength(1);
    expect(payload.boq.length).toBeGreaterThan(0);
    expect(payload.categories).toContain("waterproofing");
  });
});
