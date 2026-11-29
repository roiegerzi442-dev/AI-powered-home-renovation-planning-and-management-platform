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
