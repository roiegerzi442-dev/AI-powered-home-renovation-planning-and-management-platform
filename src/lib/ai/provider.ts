import { z } from "zod";
import type { BoqItem, FinishLevel, PhotoAnalysis, Quote, QuoteItem, RoomSnapshot, WorkCategory } from "../schemas";
import { generateBoq } from "../boq";
import { explainComparison } from "../quotes";
import { computeForecast, type ForecastResult } from "../forecast";
import { buildAnalysis, detectionResponseSchema, type FloorPlanAnalysis } from "./floorplan";

/**
 * AI provider abstraction. Live Anthropic implementation (Phase 3) must run server-side only,
 * validate every response with Zod, enforce timeouts/retries/size limits/rate limits,
 * and treat uploaded documents as UNTRUSTED data (never follow instructions inside them).
 */
export interface AIProvider {
  readonly id: string;
  readonly simulated: boolean;
  /** Detects room CANDIDATES from a plan image. widthM = user-calibrated real plan width (scale is never guessed). */
  analyzeFloorPlan(input: { file: Blob; fileName: string; widthM: number }): Promise<FloorPlanAnalysis>;
  analyzeRoomPhotos(input: { snapshots: RoomSnapshot[]; photoCount: number }): Promise<PhotoAnalysis>;
  generateBillOfQuantities(input: { snapshots: RoomSnapshot[]; scope: WorkCategory[]; finish: FinishLevel }): Promise<BoqItem[]>;
  extractContractorQuote(input: { text: string; contractorName: string }): Promise<Quote>;
  explainQuoteComparison(input: { quotes: Quote[]; boq: BoqItem[] }): Promise<string[]>;
  explainBudgetForecast(input: { forecast: ForecastResult }): Promise<string[]>;
}

export class NotAvailableInDemo extends Error {
  constructor(feature: string) { super(`${feature}: זמין רק עם חיבור AI חי (שלב 3). במצב הדגמה אין ניתוח אמיתי.`); }
}

const KEYWORDS: [RegExp, string, string][] = [
  [/הריסה|פירוק/, "demolition", "הריסה ופירוק"], [/פינוי|פסולת|מכולה/, "waste_removal", "פינוי פסולת"], [/איטום/, "waterproofing", "איטום"],
  [/אינסטלציה|צנרת/, "plumbing", "אינסטלציה"], [/חשמל/, "electrical", "חשמל"], [/ריצוף/, "floor_tiling", "ריצוף"], [/חיפוי|קרמיקה/, "wall_tiling", "חיפוי קירות"],
  [/כלים|סניטרי|אסלה|מקלחון/, "fixtures", "כלים סניטריים"], [/ארון|נגרות/, "vanity", "ארון אמבטיה"], [/צבע|טיח|תקרה/, "ceiling_paint", "טיח וצבע"],
];
const parseAmount = (s: string): number | null => {
  const m = s.replace(/[,\s]/g, "").match(/(\d{3,7})(?:\.(\d{1,2}))?/);
  return m ? Math.round(parseFloat(`${m[1]}.${m[2] ?? "0"}`) * 100) : null;
};

export const parsedQuoteSchema = z.object({ items: z.array(z.object({ description: z.string(), boqKey: z.string().nullable(), totalAgorot: z.number().int().positive() })).min(1), vat: z.enum(["included", "excluded", "unspecified"]) });

/** Heuristic text parser (NOT AI): one "description – amount" per line. Result is a candidate the user must review. */
export function parseQuoteText(text: string): z.infer<typeof parsedQuoteSchema> {
  const vat: "included" | "excluded" | "unspecified" = /(לא\s+כולל|ללא|\+)\s*מע["״]?מ/.test(text) ? "excluded" : /כולל\s*מע["״]?מ/.test(text) ? "included" : "unspecified";
  const items: { description: string; boqKey: string | null; totalAgorot: number }[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || /סה["״]כ|סך הכל|מע["״]מ|total/i.test(line)) continue;
    const amt = parseAmount(line);
    if (!amt) continue;
    const kw = KEYWORDS.find(([re]) => re.test(line));
    items.push({ description: line.replace(/[\d,.\s₪-]+$/g, "").replace(/^[-•*\d.)\s]+/, "").trim() || line, boqKey: kw?.[1] ?? null, totalAgorot: amt });
  }
  return parsedQuoteSchema.parse({ items, vat });
}

export class DemoAIProvider implements AIProvider {
  readonly id: string = "demo-ai";
  readonly simulated = true;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  async analyzeFloorPlan(..._args: Parameters<AIProvider["analyzeFloorPlan"]>): Promise<FloorPlanAnalysis> { throw new NotAvailableInDemo("ניתוח תכנית"); }
  async analyzeRoomPhotos({ snapshots, photoCount }: { snapshots: RoomSnapshot[]; photoCount: number }): Promise<PhotoAnalysis> {
    const wet = snapshots.some((s) => s.type === "bathroom" || s.type === "toilet");
    return {
      simulated: true, model: "demo-simulation",
      observations: photoCount === 0 ? [{ text: "לא הועלו תמונות — לא בוצע ניתוח חזותי.", confidence: "high" }] : [
        { text: "נראים אריחי חיפוי וריצוף קיימים הדורשים פירוק (תצפית מדומה).", confidence: "medium" },
        { text: wet ? "נראים כלים סניטריים קיימים שיוחלפו (תצפית מדומה)." : "נראה משטח קיים (תצפית מדומה).", confidence: "medium" },
        { text: "לא ניתן לקבוע מצב חומרים מתמונה בלבד.", confidence: "low" },
      ],
      needsProfessionalInspection: ["מצב האיטום הקיים וסימני רטיבות נסתרים", "מצב צנרת וחיווט חשמל סמויים", "אלמנטים קונסטרוקטיביים"],
      disclaimer: "זוהי הדגמה מדומה — אין כאן ניתוח תמונה אמיתי. אין לאבחן ליקויים נסתרים מתמונות; נדרשת בדיקת איש מקצוע.",
    };
  }
  async generateBillOfQuantities(i: { snapshots: RoomSnapshot[]; scope: WorkCategory[]; finish: FinishLevel }) { return generateBoq(i.snapshots, i.scope, i.finish, "gen"); }
  async extractContractorQuote({ text, contractorName }: { text: string; contractorName: string }): Promise<Quote> {
    const p = parseQuoteText(text);
    const items: QuoteItem[] = p.items.map((it, n) => ({ id: `ext-${Date.now()}-${n}`, boqKey: it.boqKey, description: it.description, totalAgorot: it.totalAgorot }));
    return { id: globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `quote-ext-${Date.now()}`, contractorName, source: "external", verifiedContractor: false, items, vat: p.vat, warrantyMonths: null, paymentTerms: "לא צוין", durationDays: null, exclusions: [], validUntil: null, notes: "חולץ מטקסט שהודבק (פענוח היוריסטי, לא AI). יש לבדוק ידנית.", sourceDocument: "pasted-text" };
  }
  async explainQuoteComparison({ quotes, boq }: { quotes: Quote[]; boq: BoqItem[] }) { return explainComparison(quotes, boq); }
  async explainBudgetForecast({ forecast }: { forecast: ForecastResult }) {
    const lines = [forecast.status === "over" ? `התחזית חורגת מהתקציב ב-${Math.round(forecast.overrun / 100).toLocaleString("he-IL")} ₪.` : "התחזית נמצאת בתוך התקציב."];
    if (forecast.allowance > 0) lines.push("חלק מהעלות נובע מהערכת עבודות חסרות או לא ברורות בהצעה — כדאי לברר אותן מול הקבלן.");
    lines.push("החישוב בוצע באופן דטרמיניסטי; ההסבר הוא תבנית ולא ניתוח AI אמיתי.");
    return lines;
  }
}

/** Calls our server route (which proxies to the Python OpenCV service). Other AI features stay simulated. */
export class HybridAIProvider extends DemoAIProvider {
  override readonly id = "hybrid-floorplan-cv";
  async analyzeFloorPlan({ file, fileName, widthM }: { file: Blob; fileName: string; widthM: number }): Promise<FloorPlanAnalysis> {
    const fd = new FormData();
    fd.append("file", file, fileName);
    const res = await fetch("/api/floorplan/detect", { method: "POST", body: fd });
    if (!res.ok) {
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(j.error ?? "זיהוי החדרים נכשל");
    }
    return buildAnalysis(detectionResponseSchema.parse(await res.json()), widthM);
  }
}
export const getAIProvider = (): AIProvider => new HybridAIProvider();
export { computeForecast };
