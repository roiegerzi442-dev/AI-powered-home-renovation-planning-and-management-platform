"use client";
import { useState } from "react";
import { FileText, Loader2 } from "lucide-react";
import { extractTextFromFile } from "@/lib/extract/document-text";
import { Notice } from "./ui";

/** Reads a PDF/image on the user's device and hands the extracted text to the parent for review. Nothing is uploaded. */
export function DocumentImport({ onText, label = "ייבוא מקובץ (PDF או תמונה)" }: { onText: (t: string) => void; label?: string }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="space-y-2">
      <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold hover:bg-slate-50 focus-within:ring-2 focus-within:ring-brand">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <FileText className="h-4 w-4" aria-hidden />}{busy ?? label}
        <input type="file" accept="application/pdf,image/png,image/jpeg,image/webp" className="sr-only" data-testid="doc-import" disabled={!!busy}
          onChange={async (e) => {
            const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
            setErr(null); setBusy("מעבד…");
            try { onText(await extractTextFromFile(f, (m) => setBusy(m))); } catch (x) { setErr((x as Error).message); } finally { setBusy(null); }
          }} />
      </label>
      <p className="text-xs text-slate-500">הקריאה מתבצעת במכשיר שלכם — הקובץ לא נשלח לשום שרת. בהפעלה הראשונה של זיהוי טקסט מסריקה יורדים נתוני שפה (כ-10MB). הטקסט יופיע לעריכה לפני הפענוח.</p>
      {err && <Notice tone="danger">{err}</Notice>}
    </div>
  );
}
