import { groupPhrases, type OcrWord, type Phrase } from "./room-labels";

/**
 * Browser-only: reads text labels (Hebrew + English) from a floor-plan image. Nothing is uploaded; tesseract language data comes from its CDN on first use.
 * One page-segmentation mode alone misses labels on drawings (verified on a test plan: PSM 11 lost half of them), so two passes are merged.
 */
export type PlanText = { phrases: Phrase[]; wordCount: number };
const PASSES = ["12", "3"]; // sparse text + OSD, and fully automatic

export async function readPlanLabels(image: Blob, progress?: (m: string) => void): Promise<PlanText> {
  const bmp = await createImageBitmap(image);
  const { width, height } = bmp; bmp.close();
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("heb+eng", 1, { logger: (m: { status: string; progress: number }) => progress?.(`קורא טקסט מהתכנית ${Math.round((m.progress ?? 0) * 100)}%`) });
  try {
    const seen = new Set<string>(), words: OcrWord[] = [];
    for (const psm of PASSES) {
      await worker.setParameters({ tessedit_pageseg_mode: psm as never });
      const { data } = await worker.recognize(image, {}, { blocks: true });
      for (const b of data.blocks ?? []) for (const p of b.paragraphs) for (const l of p.lines) for (const w of l.words) {
        const text = w.text.replace(/[\u200e\u200f]/g, "").trim();
        if (!text || w.confidence < 40) continue;
        const key = `${text}|${Math.round(w.bbox.x0 / 25)}|${Math.round(w.bbox.y0 / 25)}`;
        if (seen.has(key)) continue;
        seen.add(key); words.push({ text, x0: w.bbox.x0, y0: w.bbox.y0, x1: w.bbox.x1, y1: w.bbox.y1 });
      }
    }
    return { phrases: groupPhrases(words, width, height), wordCount: words.length };
  } finally { await worker.terminate(); }
}
