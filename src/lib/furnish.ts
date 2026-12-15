import type { Room } from "./schemas";
import { toMeters, type Pt } from "./geometry";

/**
 * Pure, deterministic "dressing" of the 3D illustration: doors, windows and furniture so a home does not look empty.
 * Everything here is ILLUSTRATIVE and derived from stored room geometry and room type only. It is NOT a detection of
 * real doors/furniture from the drawing, and no dimension is a measurement. The UI labels it as a demo.
 */
export type Plan = { widthM: number; heightM: number };
export type Placed = { kind: "door" | "window"; x: number; z: number; /** wall direction */ horizontal: boolean; widthM: number };
export type FurnitureKind = "bed" | "pillow" | "nightstand" | "wardrobe" | "sofa" | "table" | "chair" | "tv" | "counter" | "desk" | "toilet" | "sink" | "shower" | "rug";
export type Furniture = { kind: FurnitureKind; roomId: string; x: number; z: number; w: number; d: number; h: number; y?: number; color: number };

type Edge = { roomId: string; roomType: Room["type"]; horizontal: boolean; /** fixed coordinate (z for horizontal, x for vertical) */ c: number; lo: number; hi: number };

const AXIS_TOL = 0.12;   // an edge counts as horizontal/vertical when its off-axis drift is below this (m)
const SHARE_TOL = 0.3;   // two parallel edges closer than this are the same wall
const DOOR_W = 0.9;
const MIN_DOOR_OVERLAP = 0.9;

function edgesOf(room: Room, plan: Plan): Edge[] {
  const m = toMeters(room.polygon, plan.widthM, plan.heightM);
  const out: Edge[] = [];
  for (let i = 0; i < m.length; i++) {
    const a = m[i], b = m[(i + 1) % m.length];
    const dx = Math.abs(b.x - a.x), dz = Math.abs(b.y - a.y);
    if (dz <= AXIS_TOL && dx > 0.3) out.push({ roomId: room.id, roomType: room.type, horizontal: true, c: (a.y + b.y) / 2, lo: Math.min(a.x, b.x), hi: Math.max(a.x, b.x) });
    else if (dx <= AXIS_TOL && dz > 0.3) out.push({ roomId: room.id, roomType: room.type, horizontal: false, c: (a.x + b.x) / 2, lo: Math.min(a.y, b.y), hi: Math.max(a.y, b.y) });
  }
  return out;
}

const pt = (e: Edge, along: number): { x: number; z: number } => (e.horizontal ? { x: along, z: e.c } : { x: e.c, z: along });

/** Doors where two rooms share a wall (one per pair), an entrance door and windows on outer walls. */
export function openingsFor(rooms: Room[], plan: Plan): Placed[] {
  const edges = rooms.flatMap((r) => edgesOf(r, plan));
  const out: Placed[] = [];
  const doneDoor = new Set<string>();
  const shared = new Set<Edge>();
  const sharedIntervals = new Map<Edge, Array<[number, number]>>();
  for (let i = 0; i < edges.length; i++) {
    for (let j = i + 1; j < edges.length; j++) {
      const a = edges[i], b = edges[j];
      if (a.roomId === b.roomId || a.horizontal !== b.horizontal || Math.abs(a.c - b.c) > SHARE_TOL) continue;
      const lo = Math.max(a.lo, b.lo), hi = Math.min(a.hi, b.hi);
      if (hi - lo < 0.3) continue;
      shared.add(a); shared.add(b);
      for (const e of [a, b]) sharedIntervals.set(e, [...(sharedIntervals.get(e) ?? []), [lo, hi]]);
      const pair = a.roomId < b.roomId ? `${a.roomId}|${b.roomId}` : `${b.roomId}|${a.roomId}`;
      if (hi - lo < MIN_DOOR_OVERLAP || doneDoor.has(pair)) continue;
      doneDoor.add(pair);
      const mid = (lo + hi) / 2, c = (a.c + b.c) / 2;
      out.push({ kind: "door", ...(a.horizontal ? { x: mid, z: c } : { x: c, z: mid }), horizontal: a.horizontal, widthM: DOOR_W });
    }
  }
  // Outer wall = the part of an edge that no other room covers.
  let entrance = false;
  const byEntrancePriority = [...rooms].sort((p, q) => rank(p.type) - rank(q.type));
  for (const room of byEntrancePriority) {
    for (const e of edges.filter((x) => x.roomId === room.id)) {
      const covered = sharedIntervals.get(e) ?? [];
      const free = freeIntervals(e.lo, e.hi, covered);
      const best = free.sort((p, q) => q[1] - q[0] - (p[1] - p[0]))[0];
      if (!best) continue;
      const len = best[1] - best[0];
      if (!entrance && len >= 1.2 && (room.type === "hallway" || room.type === "living")) {
        entrance = true;
        const p = pt(e, (best[0] + best[1]) / 2);
        out.push({ kind: "door", ...p, horizontal: e.horizontal, widthM: 1 });
        continue;
      }
      if (len < 1.6 || room.type === "hallway" || room.type === "toilet") continue;
      const w = room.type === "bathroom" ? 0.6 : Math.min(1.8, len * 0.5);
      out.push({ kind: "window", ...pt(e, (best[0] + best[1]) / 2), horizontal: e.horizontal, widthM: w });
    }
  }
  void shared;
  return out;
}
const rank = (t: Room["type"]) => (t === "hallway" ? 0 : t === "living" ? 1 : 2);
function freeIntervals(lo: number, hi: number, covered: Array<[number, number]>): Array<[number, number]> {
  let free: Array<[number, number]> = [[lo, hi]];
  for (const [cl, ch] of covered) {
    free = free.flatMap(([a, b]) => (ch <= a || cl >= b ? [[a, b] as [number, number]] : [[a, Math.min(b, cl)] as [number, number], [Math.max(a, ch), b] as [number, number]].filter(([x, y]) => y - x > 0.05)));
  }
  return free;
}

function inside(p: Pt, poly: Pt[]): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}

const WALL = 0.2; // clearance from the room outline
const COL = { wood: 0x8a6a45, fabric: 0x6d7a96, light: 0xe8e2d8, dark: 0x3b3a40, white: 0xf3f1ec, green: 0x5c7a55, rug: 0xa3604a, bed: 0xcfc3b4 };

/** Furniture by room type, placed against the walls of the room's bounding box; items that fall outside the polygon are dropped. */
export function furnitureFor(room: Room, plan: Plan): Furniture[] {
  const poly = toMeters(room.polygon, plan.widthM, plan.heightM);
  const xs = poly.map((p) => p.x), zs = poly.map((p) => p.y);
  const x0 = Math.min(...xs) + WALL, x1 = Math.max(...xs) - WALL, z0 = Math.min(...zs) + WALL, z1 = Math.max(...zs) - WALL;
  const W = x1 - x0, D = z1 - z0;
  if (W < 1.1 || D < 1.1) return [];
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const items: Furniture[] = [];
  const add = (kind: FurnitureKind, x: number, z: number, w: number, d: number, h: number, color: number, y = 0) => {
    const ok = [[-1, -1], [1, -1], [-1, 1], [1, 1]].every(([sx, sz]) => inside({ x: x + (sx * w) / 2, y: z + (sz * d) / 2 }, poly)) || inside({ x, y: z }, poly) && w < 0.7 && d < 0.7;
    if (ok) items.push({ kind, roomId: room.id, x, z, w, d, h, y, color });
  };
  const area = room.areaSqm;
  const longX = W >= D;
  switch (room.type) {
    case "bedroom": {
      if (W < 2 || D < 2) break;
      // bed head on the wall at the low end of the long axis, so the room keeps a walking lane
      const bw = Math.min(1.6, (longX ? D : W) - 0.8), bl = 2.0;
      const bx = longX ? x0 + bl / 2 : cx, bz = longX ? cz : z0 + bl / 2;
      const [w, d] = longX ? [bl, bw] : [bw, bl];
      add("bed", bx, bz, w, d, 0.45, COL.bed);
      add("pillow", longX ? x0 + 0.25 : bx - (bw > 1 ? 0.35 : 0), longX ? bz - 0.35 : z0 + 0.25, longX ? 0.3 : 0.5, longX ? 0.5 : 0.3, 0.12, COL.white, 0.45);
      for (const s of [-1, 1]) add("nightstand", longX ? x0 + 0.2 : cx + s * (bw / 2 + 0.3), longX ? cz + s * (bw / 2 + 0.3) : z0 + 0.2, 0.4, 0.4, 0.45, COL.wood);
      if (area >= 9) add("wardrobe", longX ? x1 - 0.3 : cx, longX ? cz : z1 - 0.3, longX ? 0.6 : Math.min(2, W - 0.4), longX ? Math.min(2, D - 0.4) : 0.6, 2.0, COL.wood);
      break;
    }
    case "living": {
      const sofaL = Math.min(2.2, (longX ? D : W) - 0.6);
      add("rug", cx, cz, longX ? 2.4 : 3, longX ? 3 : 2.4, 0.02, COL.rug);
      add("sofa", longX ? x0 + 0.5 : cx, longX ? cz : z0 + 0.5, longX ? 0.9 : sofaL, longX ? sofaL : 0.9, 0.8, COL.fabric);
      add("table", longX ? x0 + 1.9 : cx, longX ? cz : z0 + 1.9, longX ? 0.6 : 1.0, longX ? 1.0 : 0.6, 0.4, COL.wood);
      add("tv", longX ? x1 - 0.2 : cx, longX ? cz : z1 - 0.2, longX ? 0.35 : 1.6, longX ? 1.6 : 0.35, 0.5, COL.dark);
      if (area >= 20) { // dining corner
        const dx = longX ? x1 - 1.2 : x0 + 1.2, dz = longX ? z0 + 1.1 : z1 - 1.0;
        add("table", dx, dz, 1.6, 0.9, 0.75, COL.wood);
        for (const s of [-1, 1]) for (const o of [-0.4, 0.4]) add("chair", dx + o, dz + s * 0.7, 0.4, 0.4, 0.45, COL.dark);
      }
      break;
    }
    case "kitchen": {
      add("counter", longX ? cx : cx, z0 + 0.3, Math.min(W - 0.2, 3.2), 0.6, 0.9, COL.light);
      if (D >= 2.4) add("counter", x0 + 0.3, cz, 0.6, Math.min(D - 1.2, 2.4), 0.9, COL.light);
      if (area >= 9 && W >= 2.2 && D >= 2.4) { add("table", cx + 0.3, cz + 0.3, 1.2, 0.8, 0.75, COL.wood); for (const s of [-1, 1]) add("chair", cx + 0.3, cz + 0.3 + s * 0.6, 0.4, 0.4, 0.45, COL.dark); }
      break;
    }
    case "office": {
      add("desk", cx, z0 + 0.4, Math.min(1.5, W - 0.4), 0.7, 0.75, COL.wood);
      add("chair", cx, z0 + 1.1, 0.45, 0.45, 0.5, COL.dark);
      if (area >= 8) add("wardrobe", x1 - 0.2, cz, 0.4, Math.min(1.6, D - 0.6), 1.8, COL.wood);
      break;
    }
    case "bathroom": {
      add("toilet", x0 + 0.25, z1 - 0.35, 0.4, 0.65, 0.4, COL.white);
      add("sink", x1 - 0.3, z1 - 0.25, 0.5, 0.4, 0.85, COL.white);
      if (W >= 1.6 && D >= 1.6) add("shower", x1 - 0.5, z0 + 0.5, 0.9, 0.9, 0.08, COL.light);
      break;
    }
    case "toilet": {
      add("toilet", cx, z1 - 0.35, 0.4, 0.65, 0.4, COL.white);
      if (W >= 1.2) add("sink", x1 - 0.25, z0 + 0.25, 0.4, 0.35, 0.85, COL.white);
      break;
    }
    case "balcony": {
      if (area >= 4) { add("table", cx, cz, 0.7, 0.7, 0.7, COL.wood); for (const s of [-1, 1]) add("chair", cx + s * 0.6, cz, 0.4, 0.4, 0.45, COL.green); }
      break;
    }
    default: break;
  }
  return items;
}

export function furnishHome(rooms: Room[], plan: Plan): { openings: Placed[]; furniture: Furniture[] } {
  return { openings: openingsFor(rooms, plan), furniture: rooms.flatMap((r) => furnitureFor(r, plan)) };
}
