/**
 * Free, on-device text extraction. Runs only in the browser: files never leave the user's device.
 *  - PDF with a text layer: pdf.js. Scanned PDF / image: Tesseract.js OCR (Hebrew + English).
 * OCR language data (~10 MB) is downloaded once from a public CDN by Tesseract.js on first use.
 */
export type Progress = (msg: string) => void;
export const DOC_TYPES = ["application/pdf", "image/png", "image/jpeg", "image/webp"];
export const MAX_DOC_BYTES = 10 * 1024 * 1024;

async function ocr(source: HTMLCanvasElement | Blob, progress?: Progress): Promise<string> {
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("heb+eng", 1, { logger: (m: { status: string; progress: number }) => progress?.(`${m.status} ${Math.round((m.progress ?? 0) * 100)}%`) });
  try { const { data } = await worker.recognize(source); return data.text; } finally { await worker.terminate(); }
}

type TextItem = { str: string; transform: number[] };

async function pdfText(file: File, progress?: Progress): Promise<string> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pages = Math.min(doc.numPages, 10);
  const out: string[] = [];
  for (let p = 1; p <= pages; p++) {
    progress?.(`קורא עמוד ${p} מתוך ${pages}`);
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    const items = content.items.filter((i): i is typeof i & TextItem => "str" in i && !!(i as TextItem).str.trim());
    const rows = new Map<number, TextItem[]>();
    for (const it of items) { const y = Math.round(it.transform[5] / 3); rows.set(y, [...(rows.get(y) ?? []), it]); }
    const lines = [...rows.entries()].sort((a, b) => b[0] - a[0]).map(([, r]) => {
      const heb = r.filter((i) => /[\u05d0-\u05ea]/.test(i.str)).length > r.length / 2;
      return r.sort((a, b) => (heb ? b.transform[4] - a.transform[4] : a.transform[4] - b.transform[4])).map((i) => i.str).join(" ");
    });
    let text = lines.join("\n");
    if (text.replace(/\s/g, "").length < 30) { // no usable text layer → scanned page: render + OCR
      progress?.(`עמוד ${p} נראה כסריקה — מריץ OCR`);
      const viewport = page.getViewport({ scale: 2 });
      const canvas = document.createElement("canvas"); canvas.width = viewport.width; canvas.height = viewport.height;
      await page.render({ canvas, canvasContext: canvas.getContext("2d")!, viewport }).promise;
      text = await ocr(canvas, progress);
    }
    out.push(text);
  }
  return out.join("\n");
}

export async function extractTextFromFile(file: File, progress?: Progress): Promise<string> {
  if (!DOC_TYPES.includes(file.type)) throw new Error("סוג הקובץ אינו נתמך (PDF, PNG, JPG או WebP)");
  if (file.size > MAX_DOC_BYTES) throw new Error("הקובץ גדול מדי (עד 10MB)");
  const text = file.type === "application/pdf" ? await pdfText(file, progress) : await ocr(file, progress);
  if (text.replace(/\s/g, "").length < 5) throw new Error("לא זוהה טקסט במסמך. נסו תמונה חדה יותר או הקלידו את הטקסט ידנית.");
  return text;
}
