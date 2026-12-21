import { groupPhrases, type OcrWord, type Phrase } from "./room-labels";

/** Browser-only: reads text labels (Hebrew + English) from a floor-plan image. Nothing is uploaded; tesseract language data comes from its CDN on first use. */
export async function readPlanLabels(image: Blob, progress?: (m: string) => void): Promise<Phrase[]> {
  const bmp = await createImageBitmap(image);
  const { width, height } = bmp; bmp.close();
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("heb+eng", 1, { logger: (m: { status: string; progress: number }) => progress?.(`קורא טקסט מהתכנית ${Math.round((m.progress ?? 0) * 100)}%`) });
  try {
    await worker.setParameters({ tessedit_pageseg_mode: "11" as never }); // sparse text: labels scattered over a drawing
    const { data } = await worker.recognize(image, {}, { blocks: true });
    const words: OcrWord[] = [];
    for (const b of data.blocks ?? []) for (const p of b.paragraphs) for (const l of p.lines) for (const w of l.words)
      if (w.confidence >= 40 && w.text.trim()) words.push({ text: w.text, x0: w.bbox.x0, y0: w.bbox.y0, x1: w.bbox.x1, y1: w.bbox.y1 });
    return groupPhrases(words, width, height);
  } finally { await worker.terminate(); }
}
