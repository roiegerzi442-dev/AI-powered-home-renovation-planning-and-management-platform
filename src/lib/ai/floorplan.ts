import { z } from "zod";
import { pointSchema } from "../schemas";
import { validatePolygon, toMeters } from "../geometry";

/** Response of the Python floor-plan service (services/floorplan). Validated — never trusted blindly. */
export const detectionResponseSchema = z.object({
  imageWidthPx: z.number().int().positive(),
  imageHeightPx: z.number().int().positive(),
  rooms: z.array(z.object({ polygon: z.array(pointSchema).min(3).max(200), areaFraction: z.number().min(0).max(1) })).max(60),
});
export type DetectionResponse = z.infer<typeof detectionResponseSchema>;

export type RoomCandidate = { name: string; polygon: { x: number; y: number }[] };
export type FloorPlanAnalysis = {
  simulated: false; model: "opencv-floorplan-v1";
  /** Plan size in meters derived from the USER-calibrated width and the image aspect ratio. */
  widthM: number; heightM: number;
  candidates: RoomCandidate[];
  skipped: number;
  disclaimer: string;
};

export const FLOORPLAN_DISCLAIMER = "זיהוי אוטומטי (ראייה ממוחשבת, לא הדגמה) — התוצאות הן מועמדים בלבד. הגבולות עלולים לכלול טעויות; יש לבדוק, לתקן ולאמת כל חדר. סוג החדר לא זוהה.";

/**
 * Pure: turns a service response into candidate rooms. Scale is NOT detected from the image:
 * widthM must be the user's known/calibrated plan width; heightM follows the image aspect ratio.
 */
export function buildAnalysis(res: DetectionResponse, widthM: number): FloorPlanAnalysis {
  if (!(widthM > 0)) throw new Error("יש לכייל את רוחב התכנית במטרים לפני הזיהוי");
  const heightM = Math.round((widthM * res.imageHeightPx / res.imageWidthPx) * 100) / 100;
  const candidates: RoomCandidate[] = [];
  let skipped = 0;
  for (const r of res.rooms) {
    if (!validatePolygon(toMeters(r.polygon, widthM, heightM)).ok) { skipped++; continue; }
    candidates.push({ name: `חדר ${candidates.length + 1} (מועמד)`, polygon: r.polygon });
  }
  return { simulated: false, model: "opencv-floorplan-v1", widthM, heightM, candidates, skipped, disclaimer: FLOORPLAN_DISCLAIMER };
}
