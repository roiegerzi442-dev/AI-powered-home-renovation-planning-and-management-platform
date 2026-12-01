import { ils } from "./money";
import { fromMeters, metricsFromPolygon, round, type Opening, type Pt } from "./geometry";
import { generateBoq, itemRange } from "./boq";
import { DEFAULT_ASSUMPTIONS } from "./forecast";
import type { BoqItem, Project, Property, Quote, QuoteItem, Room, RoomSnapshot, RoomType } from "./schemas";

export const DEMO_PLAN = { widthM: 12.5, heightM: 10 } as const;
export const DEMO_PROPERTY_ID = "prop-demo-1";
export const DEMO_PROJECT_ID = "proj-demo-bathroom";

const rect = (x0: number, y0: number, x1: number, y1: number): Pt[] =>
  fromMeters([{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }], DEMO_PLAN.widthM, DEMO_PLAN.heightM);
const door = (id: string, w = 0.9): Opening => ({ id, kind: "door", widthM: w, heightM: 2.1 });
const win = (id: string, w = 1.2, h = 1.2): Opening => ({ id, kind: "window", widthM: w, heightM: h });

function room(id: string, name: string, type: RoomType, r: [number, number, number, number], openings: Opening[], extra: Partial<Room> = {}): Room {
  const polygon = rect(...r);
  const ceil = 2.7;
  const m = metricsFromPolygon(polygon, DEMO_PLAN, ceil, openings);
  return {
    id, propertyId: DEMO_PROPERTY_ID, name, type, polygon, lengthM: m.lengthM, widthM: m.widthM, areaSqm: m.areaSqm, perimeterM: m.perimeterM,
    ceilingHeightM: ceil, openings, infrastructureNotes: "", photos: [], history: [], verification: "verified", ...extra,
  };
}

/** Geometrically coherent schematic: rooms tile without overlap; areas sum to exactly 100 m² (balcony included). */
export function createDemoProperty(): Property {
  const rooms: Room[] = [
    room("room-balcony", "מרפסת", "balcony", [0, 0, 3.5, 2], [door("d-bal", 1.0)]),
    room("room-living", "סלון", "living", [0, 2, 7, 6], [door("d-liv", 1.0), win("w-liv1", 2.0, 1.4), win("w-liv2", 1.5, 1.4)]),
    room("room-kitchen", "מטבח", "kitchen", [7, 2, 10, 6], [door("d-kit", 0.9), win("w-kit", 1.2, 1.2)], { infrastructureNotes: "נקודות מים וביוב בקיר המזרחי." }),
    room("room-office", "חדר עבודה", "office", [10, 2, 12.5, 6], [door("d-off"), win("w-off")]),
    room("room-master", "חדר שינה הורים", "bedroom", [0, 6, 3.75, 10], [door("d-mas"), win("w-mas", 1.6, 1.3)]),
    room("room-bedroom", "חדר שינה", "bedroom", [3.75, 6, 6.75, 10], [door("d-bed"), win("w-bed")]),
    room("room-hall", "מסדרון", "hallway", [6.75, 6, 8.75, 10], [door("d-hall", 1.1)]),
    room("room-bath", "חדר רחצה ראשי", "bathroom", [8.75, 6, 10.75, 9], [door("d-bath", 0.8), win("w-bath", 0.6, 0.6)], {
      infrastructureNotes: "נקודת ניקוז ברצפה; צנרת ראשית הוחלפה ב-2014 (נתוני דמו).", history: ["2014: החלפת צנרת (דמו)"],
    }),
    room("room-wc", "שירותים", "toilet", [8.75, 9, 10.75, 10], [door("d-wc", 0.7)]),
  ];
  return {
    id: DEMO_PROPERTY_ID, name: "דירת 4 חדרים – תל אביב", address: "רחוב הדגמה 12 (כתובת בדיונית)", city: "תל אביב-יפו", type: "apartment", floor: 3,
    totalAreaSqm: 100, roomsCount: 4, constructionYear: 1998, defaultCeilingHeightM: 2.7,
    plan: { ...DEMO_PLAN, source: "demo", fileName: "תכנית-סכמטית-דמו.svg", calibrated: true },
    rooms, history: [{ date: "2014-06-01", title: "החלפת צנרת ראשית", description: "נתוני דמו בדיוניים." }], documents: [{ name: "תכנית דירה (דמו)", kind: "plan" }],
  };
}

export const snapshotRoom = (r: Room, at = new Date().toISOString()): RoomSnapshot => {
  const m = metricsFromPolygon(r.polygon, DEMO_PLAN, r.ceilingHeightM, r.openings);
  return { roomId: r.id, name: r.name, type: r.type, areaSqm: r.areaSqm, perimeterM: r.perimeterM, lengthM: r.lengthM, widthM: r.widthM, ceilingHeightM: r.ceilingHeightM, grossWallSqm: round(r.perimeterM * r.ceilingHeightM), netWallSqm: m.netWallSqm, openings: r.openings.map((o) => ({ ...o })), verification: r.verification, takenAt: at };
};

// ---- Demo quotes (fictional). Line items sum EXACTLY to the displayed totals. ----
const item = (id: string, boqKey: string, description: string, shekels: number, matPct = 0.4, extra: Partial<QuoteItem> = {}): QuoteItem => {
  const total = ils(shekels), mat = Math.round(total * matPct);
  return { id, boqKey, description, totalAgorot: total, materialsAgorot: mat, laborAgorot: total - mat, ...extra };
};

export function createDemoQuotes(): Quote[] {
  return [
    {
      id: "quote-a", contractorName: "קבלן א׳ – שיפוצי הדגמה", source: "marketplace_demo", verifiedContractor: false, vat: "excluded", warrantyMonths: 12, durationDays: 14,
      paymentTerms: "50% מקדמה, 50% בסיום", validUntil: "2026-12-31", notes: "המחיר הזול ביותר. כלים סניטריים בדרגה חסכונית.",
      exclusions: ["פינוי פסולת", "איטום"],
      items: [
        item("a1", "demolition", "פירוק ריצוף וחיפוי", 2500, 0), item("a2", "plumbing", "אינסטלציה", 4000, 0.3), item("a3", "electrical", "חשמל", 2000, 0.3),
        item("a4", "floor_tiling", "ריצוף — אריחי קרמיקה בסיסיים", 3600, 0.5, { spec: "קרמיקה 60×60 חסכונית" }), item("a5", "wall_tiling", "חיפוי קירות", 6000, 0.5, { spec: "קרמיקה 30×60 חסכונית" }),
        item("a6", "fixtures", "כלים סניטריים", 5200, 0.8, { spec: "דרגה חסכונית" }), item("a7", "vanity", "ארון אמבטיה", 3000, 0.7), item("a8", "ceiling_paint", "טיח וצבע תקרה", 2200, 0.3),
      ],
    },
    {
      id: "quote-b", contractorName: "קבלן ב׳ – בנייה ושיפוצים (דמו)", source: "marketplace_demo", verifiedContractor: false, vat: "included", warrantyMonths: 24, durationDays: 12,
      paymentTerms: "30% מקדמה, 40% בגמר ריצוף, 30% בסיום", validUntil: "2026-12-15", notes: "כולל פינוי פסולת. האיטום מוגדר כציפוי בלבד.",
      exclusions: ["עבודות חשמל מעבר ל-8 נקודות"],
      items: [
        item("b1", "demolition", "פירוק ריצוף וחיפוי", 2400, 0), item("b2", "waste_removal", "פינוי פסולת — מכולה", 1500, 0),
        item("b3", "waterproofing", "איטום — ציפוי בלבד", 2600, 0.4, { unclear: true, note: "ציפוי בלבד, ללא בדיקת הצפה", spec: "ציפוי צמנטי" }),
        item("b4", "plumbing", "אינסטלציה", 3800, 0.3), item("b5", "electrical", "חשמל", 1900, 0.3),
        item("b6", "floor_tiling", "ריצוף", 3300, 0.5, { spec: "פורצלן 60×60 סטנדרטי" }), item("b7", "wall_tiling", "חיפוי קירות", 6000, 0.5, { spec: "פורצלן 30×60 סטנדרטי" }),
        item("b8", "fixtures", "כלים סניטריים", 5400, 0.8, { spec: "דרגה סטנדרטית" }), item("b9", "vanity", "ארון אמבטיה", 3100, 0.7), item("b10", "ceiling_paint", "טיח וצבע תקרה", 2000, 0.3),
      ],
    },
    {
      id: "quote-c", contractorName: "קבלן ג׳ – שיפוצי פרימיום (דמו)", source: "marketplace_demo", verifiedContractor: false, vat: "included", warrantyMonths: 36, durationDays: 18,
      paymentTerms: "20% מקדמה, 60% לפי אבני דרך, 20% בסיום", validUntil: "2027-01-15", notes: "מפרט מלא כולל איטום עם בדיקת הצפה ואחריות איטום בכתב.",
      exclusions: [],
      items: [
        item("c1", "demolition", "פירוק ריצוף וחיפוי", 2600, 0), item("c2", "waste_removal", "פינוי פסולת — מכולה והובלה", 1800, 0),
        item("c3", "waterproofing", "איטום מלא + בדיקת הצפה + אחריות בכתב", 3200, 0.4, { spec: "יריעה/ציפוי דו-רכיבי" }),
        item("c4", "plumbing", "אינסטלציה", 4300, 0.3), item("c5", "electrical", "חשמל", 2100, 0.3),
        item("c6", "floor_tiling", "ריצוף", 3900, 0.5, { spec: "פורצלן פרימיום 60×120" }), item("c7", "wall_tiling", "חיפוי קירות", 6800, 0.5, { spec: "פורצלן פרימיום" }),
        item("c8", "fixtures", "כלים סניטריים", 6200, 0.8, { spec: "דרגה פרימיום" }), item("c9", "vanity", "ארון אמבטיה", 3300, 0.7), item("c10", "ceiling_paint", "טיח וצבע תקרה", 2300, 0.3),
      ],
    },
  ];
}

export const DEMO_SCOPE = ["demolition", "waste_removal", "waterproofing", "plumbing", "electrical", "flooring", "bathroom", "painting"] as const;

export function createDemoProject(property: Property): Project {
  const bath = property.rooms.find((r) => r.id === "room-bath")!;
  const now = "2026-11-01T09:00:00.000Z";
  const snapshot = [snapshotRoom(bath, now)];
  return {
    id: DEMO_PROJECT_ID, name: "שיפוץ חדר רחצה ראשי", propertyId: property.id, propertyName: property.name, roomIds: [bath.id], snapshot,
    scope: [...DEMO_SCOPE], notes: "מקלחון זכוכית, ללא אמבטיה. כיור על ארון.", finish: "standard", budgetAgorot: ils(35000),
    startDate: "2027-01-10", endDate: "2027-02-10", photos: [], photoAnalysis: null,
    boq: generateBoq(snapshot, [...DEMO_SCOPE], "standard", "demo"), boqConfirmed: false, quotes: createDemoQuotes(), selectedQuoteId: null,
    assumptions: { ...DEFAULT_ASSUMPTIONS.expected }, changeOrders: [], payments: [],
    milestones: [
      { id: "m1", title: "פירוק ופינוי", dueDate: "2027-01-12", done: false }, { id: "m2", title: "איטום ובדיקת הצפה", dueDate: "2027-01-18", done: false },
      { id: "m3", title: "ריצוף וחיפוי", dueDate: "2027-01-28", done: false }, { id: "m4", title: "התקנת כלים וצבע", dueDate: "2027-02-08", done: false },
    ],
    status: "quotes", createdAt: now, isDemoSample: true,
  };
}

/** Generated (no external license) SVG "photo" for demo uploads. */
export function demoPhotoDataUrl(label = "תמונת דמו – חדר רחצה"): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420" viewBox="0 0 640 420"><defs><pattern id="t" width="40" height="40" patternUnits="userSpaceOnUse"><rect width="40" height="40" fill="#DDE3F0"/><rect x="1" y="1" width="38" height="38" fill="#EEF1F8"/></pattern></defs><rect width="640" height="420" fill="url(#t)"/><rect x="0" y="300" width="640" height="120" fill="#B9C2D8"/><rect x="60" y="120" width="140" height="180" rx="8" fill="#fff" stroke="#9AA6C4" stroke-width="3"/><rect x="420" y="170" width="150" height="130" rx="10" fill="#F7F8FC" stroke="#9AA6C4" stroke-width="3"/><circle cx="495" cy="215" r="26" fill="#C9B8F7"/><text x="320" y="60" text-anchor="middle" font-family="sans-serif" font-size="22" fill="#151C32">${label}</text><text x="320" y="86" text-anchor="middle" font-family="sans-serif" font-size="14" fill="#4A5576">illustration generated by RenovAI demo</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** Fictional marketplace quotes for ANY project: three profiles derived from that project's BOQ midpoints. Clearly demo data. */
export function demoQuotesForBoq(boq: BoqItem[]): Quote[] {
  const price = (b: BoqItem, f: number, vat: number) => Math.round((itemRange(b).mid / 100) * f * vat / 10) * 10;
  const uuid = () => (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `dq-${Math.random().toString(36).slice(2)}`);
  const mk = (_label: string, name: string, f: number, vat: Quote["vat"], skip: string[], unclear: string[], extra: Partial<Quote>): Quote => { const id = uuid(); return {
    id, contractorName: name, source: "marketplace_demo", verifiedContractor: false, vat, warrantyMonths: 12, durationDays: 14, paymentTerms: "50% מקדמה, 50% בסיום", validUntil: "2026-12-31", notes: "הצעת דמו שנוצרה אוטומטית מכתב הכמויות.", exclusions: skip.map((k) => boq.find((b) => b.key === k)?.category ?? k), ...extra,
    items: boq.filter((b) => !skip.includes(b.key)).map((b, n) => item(`${id}-${n}`, b.key, b.description, price(b, f, vat === "included" ? 1.18 : 1), 0.4, unclear.includes(b.key) ? { unclear: true, note: "היקף לא מפורט" } : {})),
  }; };
  return [
    mk("dq-a", "קבלן א׳ – הצעה זולה (דמו)", 0.82, "excluded", ["waste_removal", "waterproofing"], [], { warrantyMonths: 12 }),
    mk("dq-b", "קבלן ב׳ – הצעה מאוזנת (דמו)", 0.98, "included", [], ["waterproofing"], { warrantyMonths: 24, paymentTerms: "30% מקדמה, 40% באמצע, 30% בסיום" }),
    mk("dq-c", "קבלן ג׳ – הצעה מלאה (דמו)", 1.12, "included", [], [], { warrantyMonths: 36, paymentTerms: "20% מקדמה, 60% לפי אבני דרך, 20% בסיום" }),
  ];
}
