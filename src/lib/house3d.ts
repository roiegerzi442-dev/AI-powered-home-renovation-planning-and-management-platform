import type { Room } from "./schemas";
import { toMeters } from "./geometry";

export type WallSegment = { x1: number; z1: number; x2: number; z2: number; heightM: number; length: number };

const key = (n: number) => Math.round(n * 10) / 10;

/**
 * Pure: wall segments (meters, plan x/y -> 3D x/z) for a set of rooms, de-duplicated so a wall shared by two
 * rooms is drawn once. Height = the taller of the two rooms. Rooms are CANDIDATES until verified — the 3D view
 * is an illustration of stored geometry, not a measurement.
 */
export function wallSegments(rooms: Room[], plan: { widthM: number; heightM: number }): WallSegment[] {
  const seen = new Map<string, WallSegment>();
  for (const r of rooms) {
    const m = toMeters(r.polygon, plan.widthM, plan.heightM);
    for (let i = 0; i < m.length; i++) {
      const a = m[i], b = m[(i + 1) % m.length];
      const length = Math.hypot(b.x - a.x, b.y - a.y);
      if (length < 0.05) continue;
      const k1 = `${key(a.x)},${key(a.y)}`, k2 = `${key(b.x)},${key(b.y)}`;
      const id = k1 < k2 ? `${k1}|${k2}` : `${k2}|${k1}`;
      const prev = seen.get(id);
      if (prev) prev.heightM = Math.max(prev.heightM, r.ceilingHeightM);
      else seen.set(id, { x1: a.x, z1: a.y, x2: b.x, z2: b.y, heightM: r.ceilingHeightM, length });
    }
  }
  return [...seen.values()];
}

/** Sun position for the 3D time-of-day slider (hours 6..20). Simple arc, east to west — illustrative only. */
export function sunDirection(hour: number): { x: number; y: number; z: number; intensity: number } {
  const t = Math.min(1, Math.max(0, (hour - 6) / 14));
  const angle = Math.PI * t;
  return { x: -Math.cos(angle), y: Math.max(0.05, Math.sin(angle)), z: 0.4, intensity: Math.max(0.15, Math.sin(angle)) };
}
