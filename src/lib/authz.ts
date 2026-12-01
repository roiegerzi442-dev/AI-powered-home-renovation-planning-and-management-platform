import type { Project, Property, Room } from "./schemas";

/** Pure authorization policy. Mirrors the Postgres RLS policies (Phase 2) so it can be unit-tested; real enforcement is server/DB side. */
export type Role = "owner" | "contractor" | "admin";
export type Actor = { id: string; role: Role };
export type Owned = { ownerId: string };

export const canAccessProperty = (a: Actor, p: Owned) => a.role === "admin" ? false /* admins see metadata only, not private files */ : a.role === "owner" && p.ownerId === a.id;
export const canAccessFile = (a: Actor, f: Owned & { sharedWith?: string[] }) => (a.role === "owner" && f.ownerId === a.id) || (a.role === "contractor" && !!f.sharedWith?.includes(a.id));

export type QuoteRequestShare = {
  area: string; scopeCategories: string[]; rooms: { name: string; type: string; areaSqm: number; perimeterM: number; ceilingHeightM: number }[];
  photoIds: string[]; finish: string; boqItemIds: string[]; timeline: { start: string; end: string }; notes: string;
};
export type ShareConsent = { approvedPhotoIds: string[]; shareFloorPlan: boolean };

/** What a contractor may see: city only (never exact address), selected rooms only, approved photos only, no floor plan unless consented. */
export function buildQuoteRequestShare(project: Project, property: Property, consent: ShareConsent): QuoteRequestShare & { floorPlanShared: boolean } {
  const rooms = project.snapshot.map((s) => ({ name: s.name, type: s.type, areaSqm: s.areaSqm, perimeterM: s.perimeterM, ceilingHeightM: s.ceilingHeightM }));
  return {
    area: property.city, scopeCategories: project.scope, rooms,
    photoIds: project.photos.filter((p) => p.kind === "current" && consent.approvedPhotoIds.includes(p.id)).map((p) => p.id),
    finish: project.finish, boqItemIds: project.boq.map((b) => b.id), timeline: { start: project.startDate, end: project.endDate }, notes: project.notes,
    floorPlanShared: consent.shareFloorPlan,
  };
}
export type { Room };

export type RequestPayload = {
  area: string; categories: string[]; finish: string; timeline: { start: string; end: string }; notes: string; photoPaths: string[];
  rooms: { name: string; type: string; areaSqm: number; lengthM: number; widthM: number; perimeterM: number; ceilingHeightM: number; netWallSqm: number; openings: number }[];
  boq: { key: string; category: string; description: string; unit: string; quantity: number; confidence: string; notes: string }[];
};

const COMPLETE = ["demolition", "waste_removal", "flooring", "plaster", "painting", "plumbing", "electrical", "waterproofing"];

/**
 * The ONLY data a contractor receives. Deliberately excludes: exact address, owner identity, floor plan, unapproved photos,
 * unselected rooms and the owner's price estimates (so they cannot anchor on them).
 */
export function buildRequestPayload(project: Project, property: Property, approvedPhotoPaths: string[]): RequestPayload {
  const own = new Set(project.photos.filter((p) => p.kind === "current" && p.storagePath).map((p) => p.storagePath as string));
  const categories = [...new Set(project.scope.flatMap((c) => (c === "complete" ? COMPLETE : [c])))];
  return {
    area: property.city, categories, finish: project.finish, timeline: { start: project.startDate, end: project.endDate }, notes: project.notes,
    photoPaths: approvedPhotoPaths.filter((p) => own.has(p)),
    rooms: project.snapshot.map((s) => ({ name: s.name, type: s.type, areaSqm: s.areaSqm, lengthM: s.lengthM, widthM: s.widthM, perimeterM: s.perimeterM, ceilingHeightM: s.ceilingHeightM, netWallSqm: s.netWallSqm, openings: s.openings.length })),
    boq: project.boq.map((b) => ({ key: b.key, category: b.category, description: b.description, unit: b.unit, quantity: b.quantity, confidence: b.confidence, notes: b.notes })),
  };
}
