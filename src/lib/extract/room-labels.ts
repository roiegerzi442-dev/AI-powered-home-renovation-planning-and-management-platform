import type { RoomType } from "../schemas";

/**
 * Pure (no OCR here): maps text found on a floor-plan image (Hebrew or English) onto detected room polygons.
 * Output names/types are CANDIDATES (rooms stay "ai_candidate" until the user verifies them). Unrecognised text is ignored,
 * so OCR noise never becomes a room name.
 */
export type Pt = { x: number; y: number };
export type OcrWord = { text: string; x0: number; y0: number; x1: number; y1: number }; // pixels
export type Phrase = { text: string; cx: number; cy: number };                           // centre, normalised 0..1

type Def = { type: RoomType; name: string; words: string[] };
// More specific entries first. Hebrew and English synonyms; matched on normalised text.
const DEFS: Def[] = [
  { type: "toilet", name: "שירותים", words: ["שירותים", "שרותים", "שירותי אורחים", "wc", "toilet", "powder room", "lavatory", "restroom"] },
  { type: "bathroom", name: "חדר רחצה", words: ["חדר רחצה", "רחצה", "אמבטיה", "אמבט", "מקלחת", "מקלחון", "חדר אמבטיה", "bathroom", "bath", "shower", "ensuite", "en-suite"] },
  { type: "kitchen", name: "מטבח", words: ["מטבח", "מטבחון", "kitchen", "kitchenette", "kit", "kitch", "itchen", "chen"] },
  { type: "living", name: "פינת אוכל", words: ["פינת אוכל", "חדר אוכל", "אוכל", "dining room", "dining", "din"] },
  { type: "living", name: "סלון", words: ["סלון", "חדר מגורים", "מגורים", "living room", "living", "salon", "lounge", "family room", "great room", "great rm", "great", "liv", "fam"] },
  { type: "bedroom", name: "חדר שינה", words: ["חדר שינה", "חדר הורים", "הורים", "חדר ילדים", "ילדים", "שינה", "bedroom", "bed room", "bdrm", "master suite", "master", "suite", "mbr", "br", "bed", "kids room", "guest room"] },
  { type: "office", name: "חדר עבודה", words: ["חדר עבודה", "משרד", "עבודה", "office", "study", "home office"] },
  { type: "hallway", name: "מסדרון", words: ["מסדרון", "פרוזדור", "כניסה", "לובי", "hallway", "hall", "corridor", "entrance", "entry", "lobby", "foyer"] },
  { type: "balcony", name: "מרפסת", words: ["מרפסת", "מרפסת שירות", "גינה", "חצר", "balcony", "terrace", "patio", "deck", "porch", "garden"] },
  { type: "other", name: "ממ\"ד", words: ["ממד", "מרחב מוגן", "safe room", "mamad", "shelter"] },
  { type: "other", name: "מוסך", words: ["מוסך", "חניה", "חנייה", "garage", "parking", "carport"] },
  { type: "other", name: "מחסן", words: ["מחסן", "אחסון", "storage", "store room", "storeroom", "closet", "utility"] },
  { type: "other", name: "מזווה", words: ["מזווה", "pantry", "antry"] },
  { type: "other", name: "חדר כביסה", words: ["כביסה", "laundry", "washing"] },
  { type: "other", name: "חדר ארונות", words: ["חדר ארונות", "wic", "w.i.c", "walk-in", "walk in", "dressing", "wardrobe"] },
];

const norm = (s: string) => s.toLowerCase().replace(/[\u0591-\u05c7]/g, "").replace(/[״“”"׳'’`]/g, "").replace(/[^\u05d0-\u05eaa-z0-9\s-]/g, " ").replace(/\s+/g, " ").trim();
function lev(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

/** Best matching room definition for a text, with a score (longer / more specific synonym wins). Short words need an exact token match. */
export function matchRoomText(text: string): { def: Def; score: number } | null {
  const t = norm(text);
  if (!t || /^\d+([.,]\d+)?\s*(מ|m|cm|ס"מ|sqm)?$/.test(t)) return null;
  const tokens = t.split(" ");
  let best: { def: Def; score: number } | null = null;
  for (const def of DEFS) for (const w0 of def.words) {
    const w = norm(w0);
    let hit = false;
    if (w.includes(" ")) hit = ` ${t} `.includes(` ${w} `);
    else hit = tokens.some((tk) => tk === w || (w.length >= 5 && tk.length >= 5 && lev(tk, w) <= 1));
    if (hit && (!best || w.length > best.score)) best = { def, score: w.length };
  }
  return best;
}

/** Merge OCR words that sit on the same line and close together into phrases ("חדר שינה", "living room"). Coordinates normalised by image size. */
export function groupPhrases(words: OcrWord[], imgW: number, imgH: number): Phrase[] {
  const ws = words.filter((w) => w.text.trim()).map((w) => ({ ...w, h: w.y1 - w.y0 })).sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
  const used = new Set<number>(), out: Phrase[] = [];
  const mk = (grp: typeof ws) => {
    const x0 = Math.min(...grp.map((g) => g.x0)), x1 = Math.max(...grp.map((g) => g.x1)), y0 = Math.min(...grp.map((g) => g.y0)), y1 = Math.max(...grp.map((g) => g.y1));
    // Hebrew reads right-to-left; order by x descending when most tokens are Hebrew.
    const heb = grp.filter((g) => /[\u05d0-\u05ea]/.test(g.text)).length > grp.length / 2;
    const text = [...grp].sort((a, b) => (heb ? b.x0 - a.x0 : a.x0 - b.x0)).map((g) => g.text).join(" ");
    out.push({ text, cx: (x0 + x1) / 2 / imgW, cy: (y0 + y1) / 2 / imgH });
  };
  ws.forEach((w, i) => {
    if (used.has(i)) return;
    const grp = [w]; used.add(i);
    let grew = true;
    while (grew) {
      grew = false;
      ws.forEach((o, j) => {
        if (used.has(j)) return;
        const sameLine = Math.abs((o.y0 + o.y1) / 2 - grp.reduce((s, g) => s + (g.y0 + g.y1) / 2, 0) / grp.length) < Math.max(o.h, w.h) * 0.6;
        const gap = Math.min(...grp.map((g) => Math.max(o.x0 - g.x1, g.x0 - o.x1)));
        if (sameLine && gap < Math.max(o.h, w.h) * 1.2) { grp.push(o); used.add(j); grew = true; }
      });
    }
    mk(grp);
  });
  // Also keep single words, so "kitchen" next to an unrelated word is still found.
  for (const w of ws) out.push({ text: w.text, cx: (w.x0 + w.x1) / 2 / imgW, cy: (w.y0 + w.y1) / 2 / imgH });
  return out;
}

export function pointInPolygon(p: Pt, poly: Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

export type Labelable = { name: string; type: RoomType; polygon: Pt[] };
const centre = (poly: Pt[]): Pt => { const xs = poly.map((p) => p.x), ys = poly.map((p) => p.y); return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 }; };
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * Names candidates from text inside them. A room's own label usually sits near its middle, whereas a neighbour's label that
 * merely falls inside an oversized/merged polygon sits near the edge — so the phrase closest to the room's centre wins
 * (synonym specificity only breaks ties), and each phrase can name just ONE room (the one whose centre it is closest to).
 * Duplicate names get numbers (חדר שינה 1, 2). Returns how many rooms were named.
 */
export function labelCandidates<T extends Labelable>(candidates: T[], phrases: Phrase[]): { candidates: T[]; named: number } {
  const centres = candidates.map((c) => centre(c.polygon));
  const matched = phrases.map((ph) => ({ ph, m: matchRoomText(ph.text) })).filter((x): x is { ph: Phrase; m: NonNullable<ReturnType<typeof matchRoomText>> } => !!x.m);
  const owner = matched.map(({ ph }) => {
    let best = -1, bd = Infinity;
    candidates.forEach((c, i) => { if (!pointInPolygon({ x: ph.cx, y: ph.cy }, c.polygon)) return; const d = dist({ x: ph.cx, y: ph.cy }, centres[i]); if (d < bd) { bd = d; best = i; } });
    return best;
  });
  const picks = candidates.map((_, i) => {
    let best: { def: Def; score: number; d: number } | null = null;
    matched.forEach(({ ph, m }, k) => {
      if (owner[k] !== i) return;
      const d = dist({ x: ph.cx, y: ph.cy }, centres[i]);
      if (!best || d < best.d - 0.02 || (Math.abs(d - best.d) <= 0.02 && m.score > best.score)) best = { def: m.def, score: m.score, d };
    });
    return (best as { def: Def } | null)?.def ?? null;
  });
  const total = new Map<string, number>(), seen = new Map<string, number>();
  for (const d of picks) if (d) total.set(d.name, (total.get(d.name) ?? 0) + 1);
  let named = 0;
  const out = candidates.map((c, i) => {
    const d = picks[i];
    if (!d) return c;
    named++;
    const n = (seen.get(d.name) ?? 0) + 1; seen.set(d.name, n);
    return { ...c, name: (total.get(d.name) ?? 0) > 1 ? `${d.name} ${n}` : d.name, type: d.type };
  });
  return { candidates: out, named };
}
