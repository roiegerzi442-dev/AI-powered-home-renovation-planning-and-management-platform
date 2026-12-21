import { groupPhrases, matchRoomText, type OcrWord, type Phrase } from "./room-labels";

/**
 * Browser-only: reads text labels (Hebrew + English) from a floor-plan image. Nothing is uploaded; tesseract language data comes from its CDN on first use.
 * One page-segmentation mode alone misses labels on drawings (verified on a test plan: PSM 11 lost half of them), so two passes are merged.
 */
export type PlanText = { phrases: Phrase[]; wordCount: number };
// Pass = [page-segmentation mode, upscale]. Small drawings also get a 2x pass: tiny labels (KITCHEN, WIC) are often only readable enlarged.
const PASSES: [string, number][] = [["12", 1], ["3", 1], ["12", 2]];

export async function readPlanLabels(image: Blob, progress?: (m: string) => void): Promise<PlanText> {
  const bmp = await createImageBitmap(image);
  const { width, height } = bmp; bmp.close();
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("heb+eng", 1, { logger: (m: { status: string; progress: number }) => progress?.(`קורא טקסט מהתכנית ${Math.round((m.progress ?? 0) * 100)}%`) });
  try {
    const seen = new Set<string>(), words: OcrWord[] = [];
    for (const [psm, scale] of PASSES) {
      if (scale > 1 && width > 2000) continue;
      await worker.setParameters({ tessedit_pageseg_mode: psm as never });
      let input: Blob | HTMLCanvasElement = image;
      if (scale > 1) { const c = document.createElement("canvas"); c.width = width * scale; c.height = height * scale; const bmp2 = await createImageBitmap(image); c.getContext("2d")!.drawImage(bmp2, 0, 0, c.width, c.height); bmp2.close(); input = c; }
      const { data } = await worker.recognize(input, {}, { blocks: true });
      for (const b of data.blocks ?? []) for (const p of b.paragraphs) for (const l of p.lines) for (const w of l.words) {
        const text = w.text.replace(/[\u200e\u200f]/g, "").trim();
        // Low-confidence words are kept only when they look like a known room word (e.g. a garbled "WIC").
        if (!text || (w.confidence < 40 && !(w.confidence >= 15 && matchRoomText(text)))) continue;
        const bb = { x0: w.bbox.x0 / scale, y0: w.bbox.y0 / scale, x1: w.bbox.x1 / scale, y1: w.bbox.y1 / scale };
        const key = `${text.toLowerCase()}|${Math.round(bb.x0 / 25)}|${Math.round(bb.y0 / 25)}`;
        if (seen.has(key)) continue;
        seen.add(key); words.push({ text, ...bb });
      }
    }
    return { phrases: groupPhrases(words, width, height), wordCount: words.length };
  } finally { await worker.terminate(); }
}
