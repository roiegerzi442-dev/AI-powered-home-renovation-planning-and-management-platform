import type { SupabaseClient } from "@supabase/supabase-js";
import type { Property, Room } from "../schemas";

/**
 * Cloud persistence for properties + rooms (Phase 2, slice 1). Access control is enforced by Postgres RLS,
 * not by this code. Plan IMAGES are not stored yet (private Storage comes later); only plan dimensions are.
 * Projects/quotes are still local-only in this slice.
 */
const DEFAULT_PLAN: Property["plan"] = { widthM: 12.5, heightM: 10, source: "none", calibrated: false };

const fail = (what: string, e: { message: string } | null) => { if (e) throw new Error(`${what}: ${e.message}`); };

export async function loadProperties(sb: SupabaseClient): Promise<Property[]> {
  const { data: props, error } = await sb.from("properties").select("*").order("created_at");
  fail("טעינת נכסים", error);
  if (!props?.length) return [];
  const ids = props.map((p) => p.id);
  const [{ data: plans, error: e2 }, { data: rooms, error: e3 }] = await Promise.all([
    sb.from("floor_plans").select("*").in("property_id", ids),
    sb.from("rooms").select("*, room_measurements(*), room_openings(*)").in("property_id", ids),
  ]);
  fail("טעינת תכניות", e2); fail("טעינת חדרים", e3);
  return props.map((p): Property => {
    const plan = plans?.find((x) => x.property_id === p.id);
    return {
      id: p.id, name: p.name, address: p.address, city: p.city, type: p.property_type, floor: p.floor ?? 0, totalAreaSqm: Number(p.total_area_sqm),
      roomsCount: Number(p.rooms_count ?? 1), constructionYear: p.construction_year ?? 2000, defaultCeilingHeightM: Number(p.default_ceiling_height_m ?? 2.6),
      plan: plan ? { widthM: Number(plan.width_m), heightM: Number(plan.height_m), source: "upload", calibrated: !!plan.calibrated } : DEFAULT_PLAN,
      rooms: (rooms ?? []).filter((r) => r.property_id === p.id).map((r): Room => {
        const m = [...(r.room_measurements ?? [])].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0];
        return {
          id: r.id, propertyId: p.id, name: r.name, type: r.room_type, polygon: r.polygon, ceilingHeightM: Number(r.ceiling_height_m),
          lengthM: Number(m?.length_m ?? 1), widthM: Number(m?.width_m ?? 1), areaSqm: Number(m?.area_sqm ?? 1), perimeterM: Number(m?.perimeter_m ?? 4),
          openings: (r.room_openings ?? []).map((o: { id: string; kind: "door" | "window"; width_m: number; height_m: number }) => ({ id: o.id, kind: o.kind, widthM: Number(o.width_m), heightM: Number(o.height_m) })),
          infrastructureNotes: r.infrastructure_notes ?? "", photos: [], history: [], verification: r.verification,
        };
      }),
      history: [], documents: [],
    };
  });
}

async function saveRoom(sb: SupabaseClient, r: Room) {
  const { error } = await sb.from("rooms").upsert({ id: r.id, property_id: r.propertyId, name: r.name, room_type: r.type, polygon: r.polygon, ceiling_height_m: r.ceilingHeightM, infrastructure_notes: r.infrastructureNotes, verification: r.verification });
  fail("שמירת חדר", error);
  fail("עדכון מידות", (await sb.from("room_measurements").delete().eq("room_id", r.id)).error);
  fail("שמירת מידות", (await sb.from("room_measurements").insert({ room_id: r.id, length_m: r.lengthM, width_m: r.widthM, area_sqm: r.areaSqm, perimeter_m: r.perimeterM, source: r.verification === "verified" ? "verified" : "manual" })).error);
  fail("עדכון פתחים", (await sb.from("room_openings").delete().eq("room_id", r.id)).error);
  if (r.openings.length) fail("שמירת פתחים", (await sb.from("room_openings").insert(r.openings.map((o) => ({ room_id: r.id, kind: o.kind, width_m: o.widthM, height_m: o.heightM })))).error);
}

async function saveProperty(sb: SupabaseClient, userId: string, p: Property) {
  const { error } = await sb.from("properties").upsert({ id: p.id, owner_id: userId, name: p.name, address: p.address, city: p.city, property_type: p.type, floor: p.floor, total_area_sqm: p.totalAreaSqm, rooms_count: p.roomsCount, construction_year: p.constructionYear, default_ceiling_height_m: p.defaultCeilingHeightM, updated_at: new Date().toISOString() });
  fail("שמירת נכס", error);
  fail("עדכון תכנית", (await sb.from("floor_plans").delete().eq("property_id", p.id)).error);
  fail("שמירת תכנית", (await sb.from("floor_plans").insert({ property_id: p.id, storage_path: "", mime_type: "none", width_m: p.plan.widthM, height_m: p.plan.heightM, calibrated: p.plan.calibrated })).error);
}

const sig = (x: unknown) => JSON.stringify(x);
const roomSig = (r: Room) => sig({ ...r, openings: r.openings.map((o) => [o.kind, o.widthM, o.heightM]) });
const propSig = (p: Property) => sig({ ...p, rooms: undefined, history: undefined, documents: undefined, plan: { ...p.plan, imageDataUrl: undefined } });

/** Writes only what changed between two property lists (new/changed upserted, removed deleted). */
export async function syncProperties(sb: SupabaseClient, userId: string, prev: Property[], next: Property[]) {
  for (const p of prev) if (!next.some((n) => n.id === p.id)) fail("מחיקת נכס", (await sb.from("properties").delete().eq("id", p.id)).error);
  for (const n of next) {
    const old = prev.find((p) => p.id === n.id);
    if (!old || propSig(old) !== propSig(n)) await saveProperty(sb, userId, n);
    for (const o of old?.rooms ?? []) if (!n.rooms.some((r) => r.id === o.id)) fail("מחיקת חדר", (await sb.from("rooms").delete().eq("id", o.id)).error);
    for (const r of n.rooms) {
      const or = old?.rooms.find((x) => x.id === r.id);
      if (!or || roomSig(or) !== roomSig(r)) await saveRoom(sb, r);
    }
  }
}
