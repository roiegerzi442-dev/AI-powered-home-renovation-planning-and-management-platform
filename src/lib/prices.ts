import type { FinishLevel } from "./schemas";

/**
 * ILLUSTRATIVE price book (ex-VAT, ILS). NOT verified Israeli market data.
 * Standard-finish ranges; economy/premium derived with documented multipliers.
 * Verified records must live in a separate table (market_prices.verification = 'verified').
 */
export const PRICE_DATA_STATUS = "demo" as const;
export const PRICE_DISCLAIMER = "המחירים להמחשה בלבד (נתוני דמו) ואינם מחירי שוק מאומתים.";

export type PriceEntry = {
  key: string; category: string; description: string; unit: string;
  labor: [number, number]; material: [number, number] | null; wastePct: number; lump: boolean;
};

export const PRICE_BOOK: PriceEntry[] = [
  { key: "demolition", category: "הריסה ופירוק", description: "פירוק ריצוף וחיפוי קיימים", unit: 'מ"ר', labor: [55, 85], material: null, wastePct: 0, lump: false },
  { key: "waste_removal", category: "פינוי פסולת", description: "פינוי פסולת בנייה (מכולה/הובלה)", unit: "הובלה", labor: [1100, 1900], material: null, wastePct: 0, lump: true },
  { key: "waterproofing", category: "איטום", description: "איטום רצפה ושוליים, כולל בדיקת הצפה", unit: 'מ"ר', labor: [110, 170], material: [70, 130], wastePct: 0.1, lump: false },
  { key: "plumbing", category: "אינסטלציה", description: "עבודות אינסטלציה (פאושלי, דורש אישור היקף)", unit: "פאושלי", labor: [2800, 4500], material: null, wastePct: 0, lump: true },
  { key: "electrical", category: "חשמל", description: "עבודות חשמל (פאושלי, דורש אישור היקף)", unit: "פאושלי", labor: [1400, 2600], material: null, wastePct: 0, lump: true },
  { key: "floor_tiling", category: "ריצוף", description: "ריצוף רצפה (עבודה וחומר)", unit: 'מ"ר', labor: [90, 140], material: [80, 180], wastePct: 0.1, lump: false },
  { key: "wall_tiling", category: "חיפוי קירות", description: "חיפוי קירות באריחים (עבודה וחומר)", unit: 'מ"ר', labor: [100, 150], material: [80, 180], wastePct: 0.1, lump: false },
  { key: "fixtures", category: "כלים סניטריים", description: "אסלה, כיור, סוללות וערכת מקלחת", unit: "סט", labor: [0, 0], material: [4000, 6000], wastePct: 0, lump: true },
  { key: "vanity", category: "נגרות", description: "ארון אמבטיה", unit: "יח׳", labor: [300, 500], material: [1500, 2700], wastePct: 0, lump: true },
  { key: "ceiling_paint", category: "צבע וטיח", description: "תיקוני טיח וצביעת תקרה", unit: 'מ"ר', labor: [70, 110], material: [40, 70], wastePct: 0.1, lump: false },
  { key: "wall_paint", category: "צבע וטיח", description: "צביעת קירות", unit: 'מ"ר', labor: [25, 45], material: [15, 30], wastePct: 0.1, lump: false },
  { key: "plaster", category: "טיח", description: "טיח קירות", unit: 'מ"ר', labor: [55, 90], material: [20, 40], wastePct: 0.05, lump: false },
  { key: "drywall", category: "גבס", description: "תקרת גבס", unit: 'מ"ר', labor: [120, 180], material: [60, 110], wastePct: 0.1, lump: false },
  { key: "carpentry", category: "נגרות", description: "עבודות נגרות (פאושלי, דורש תכנון)", unit: "פאושלי", labor: [1500, 3000], material: [1000, 3000], wastePct: 0, lump: true },
  { key: "kitchen", category: "מטבח", description: "שיפוץ מטבח (פאושלי, דורש תכנון ומדידה)", unit: "פאושלי", labor: [4000, 9000], material: [12000, 32000], wastePct: 0, lump: true },
  { key: "door_window", category: "דלתות וחלונות", description: "החלפת פתח (דלת/חלון)", unit: "יח׳", labor: [400, 700], material: [1200, 4000], wastePct: 0, lump: false },
];

export const priceByKey = (key: string): PriceEntry => {
  const e = PRICE_BOOK.find((p) => p.key === key);
  if (!e) throw new Error(`Unknown price key: ${key}`);
  return e;
};

/** Finish multipliers on [labor, material] — illustrative assumptions. */
export const FINISH_MULT: Record<FinishLevel, { labor: number; material: number }> = {
  economy: { labor: 0.9, material: 0.75 },
  standard: { labor: 1, material: 1 },
  premium: { labor: 1.2, material: 1.6 },
};

export const REGIONS = [
  { id: "tel_aviv", label: "תל אביב והמרכז הצפוני", mult: 1.12 },
  { id: "center", label: "מרכז", mult: 1.0 },
  { id: "jerusalem", label: "ירושלים", mult: 1.05 },
  { id: "north", label: "צפון", mult: 0.9 },
  { id: "south", label: "דרום", mult: 0.88 },
] as const;
