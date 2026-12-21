import { z } from "zod";
import { pointSchema, type RoomType } from "../schemas";
import { validatePolygon, toMeters } from "../geometry";

/** Response of the Python floor-plan service (services/floorplan). Validated — never trusted blindly. */
export const detectionResponseSchema = z.object({
  imageWidthPx: z.number().int().positive(),
  imageHeightPx: z.number().int().positive(),
  rooms: z.array(z.object({ polygon: z.array(pointSchema).min(3).max(200), areaFraction: z.number().min(0).max(1), kind: z.enum(["room", "passage"]).default("room") })).max(60),
});
export type DetectionResponse = z.input<typeof detectionResponseSchema>;

export type RoomCandidate = { name: string; type: RoomType; polygon: { x: number; y: number }[] };
export type FloorPlanAnalysis = {
  simulated: false; model: "opencv-floorplan-v1";
  /** Plan size in meters derived from the USER-calibrated width and the image aspect ratio. */
  widthM: number; heightM: number;
  candidates: RoomCandidate[];
  skipped: number;
  disclaimer: string;
};

export const FLOORPLAN_DISCLAIMER = "זיהוי אוטומטי (ראייה ממוחשבת, לא הדגמה) — התוצאות הן מועמדים בלבד. הגבולות עלולים לכלול טעויות; יש לבדוק, לתקן ולאמת כל חדר. סוג החדר לא זוהה (חללי מעבר מסומנים כ\"מסדרון\" לפי צורה ובהיעדר שם/טקסט בתכנית).";

/**
 * Pure: turns a service response into candidate rooms. Scale is NOT detected from the image:
 * widthM must be the user's known/calibrated plan width; heightM follows the image aspect ratio.
 */
export function buildAnalysis(res: DetectionResponse, widthM: number): FloorPlanAnalysis {
  if (!(widthM > 0)) throw new Error("יש לכייל את רוחב התכנית במטרים לפני הזיהוי");
  const heightM = Math.round((widthM * res.imageHeightPx / res.imageWidthPx) * 100) / 100;
  const candidates: RoomCandidate[] = [];
  let skipped = 0, rooms = 0, passages = 0;
  for (const r of res.rooms) {
    if (!validatePolygon(toMeters(r.polygon, widthM, heightM)).ok) { skipped++; continue; }
    // Passages (hallways, circulation space) are kept as their own space so they are not counted into a room's area.
    if (r.kind === "passage") { passages++; candidates.push({ name: `חלל מעבר ${passages} (מועמד)`, type: "hallway", polygon: r.polygon }); }
    else { rooms++; candidates.push({ name: `חדר ${rooms} (מועמד)`, type: "other", polygon: r.polygon }); }
  }
  return { simulated: false, model: "opencv-floorplan-v1", widthM, heightM, candidates, skipped, disclaimer: FLOORPLAN_DISCLAIMER };
}
