/** Pure geometry helpers. Plan coordinates are normalized 0..1; real size comes from the plan's width/height in meters. */
export type Pt = { x: number; y: number };
export type Opening = { id: string; kind: "door" | "window"; widthM: number; heightM: number; label?: string };

export const round = (n: number, d = 2): number => {
  const f = 10 ** d;
  return Math.round((n + Number.EPSILON) * f) / f;
};

export const toMeters = (poly: Pt[], planWidthM: number, planHeightM: number): Pt[] =>
  poly.map((p) => ({ x: p.x * planWidthM, y: p.y * planHeightM }));

export const fromMeters = (poly: Pt[], planWidthM: number, planHeightM: number): Pt[] =>
  poly.map((p) => ({ x: p.x / planWidthM, y: p.y / planHeightM }));

/** Shoelace area (m²) for a simple polygon given in meters. */
export function polygonAreaSqm(m: Pt[]): number {
  if (m.length < 3) return 0;
  let s = 0;
  for (let i = 0; i < m.length; i++) {
    const a = m[i], b = m[(i + 1) % m.length];
    s += a.x * b.y - b.x * a.y;
  }
  return Math.abs(s) / 2;
}

export function polygonPerimeterM(m: Pt[]): number {
  let p = 0;
  for (let i = 0; i < m.length; i++) {
    const a = m[i], b = m[(i + 1) % m.length];
    p += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return p;
}

export const rectAreaSqm = (lengthM: number, widthM: number): number => lengthM * widthM;
export const rectPerimeterM = (lengthM: number, widthM: number): number => 2 * (lengthM + widthM);

export const grossWallAreaSqm = (perimeterM: number, ceilingHeightM: number): number => perimeterM * ceilingHeightM;
export const openingAreaSqm = (openings: Opening[]): number => openings.reduce((s, o) => s + o.widthM * o.heightM, 0);
/** Net wall area: gross minus openings (never below zero). */
export const netWallAreaSqm = (grossSqm: number, openings: Opening[]): number => Math.max(0, grossSqm - openingAreaSqm(openings));

/** Material quantity incl. waste allowance. Applies to MATERIALS only, never to labor quantities. */
export const withWaste = (qty: number, wastePct: number): number => qty * (1 + wastePct);

function segIntersect(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const o = (p: Pt, q: Pt, r: Pt) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const o1 = o(a, b, c), o2 = o(a, b, d), o3 = o(c, d, a), o4 = o(c, d, b);
  return o1 * o2 < 0 && o3 * o4 < 0;
}

export type PolygonCheck = { ok: true } | { ok: false; reason: string };

/** Validates a polygon: ≥3 points, non-zero area, no self-intersections. */
export function validatePolygon(poly: Pt[]): PolygonCheck {
  if (poly.length < 3) return { ok: false, reason: "נדרשות לפחות 3 נקודות" };
  if (poly.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.y))) return { ok: false, reason: "קואורדינטות לא תקינות" };
  if (polygonAreaSqm(poly) < 1e-6) return { ok: false, reason: "שטח אפס" };
  const n = poly.length;
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      if (Math.abs(i - j) === 1 || (i === 0 && j === n - 1)) continue;
      if (segIntersect(poly[i], poly[(i + 1) % n], poly[j], poly[(j + 1) % n])) return { ok: false, reason: "הצורה חוצה את עצמה" };
    }
  return { ok: true };
}

export const isAxisAlignedRect = (m: Pt[]): boolean => {
  if (m.length !== 4) return false;
  const xs = new Set(m.map((p) => round(p.x, 4))), ys = new Set(m.map((p) => round(p.y, 4)));
  return xs.size === 2 && ys.size === 2;
};

export const bounds = (m: Pt[]) => {
  const xs = m.map((p) => p.x), ys = m.map((p) => p.y);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
};

export const centroid = (pts: Pt[]): Pt => ({ x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length });

export type RoomMetrics = { areaSqm: number; perimeterM: number; lengthM: number; widthM: number; grossWallSqm: number; netWallSqm: number };

/** Derive all metrics for a room from its polygon (normalized) and plan size. For irregular shapes length/width are the bounding box. */
export function metricsFromPolygon(poly: Pt[], plan: { widthM: number; heightM: number }, ceilingM: number, openings: Opening[]): RoomMetrics {
  const m = toMeters(poly, plan.widthM, plan.heightM);
  const b = bounds(m);
  const area = polygonAreaSqm(m), per = polygonPerimeterM(m);
  const gross = grossWallAreaSqm(per, ceilingM);
  const dims = [b.maxX - b.minX, b.maxY - b.minY].sort((x, y) => y - x);
  return { areaSqm: round(area), perimeterM: round(per), lengthM: round(dims[0]), widthM: round(dims[1]), grossWallSqm: round(gross), netWallSqm: round(netWallAreaSqm(gross, openings)) };
}
