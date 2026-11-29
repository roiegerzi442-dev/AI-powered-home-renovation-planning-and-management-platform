"use client";
import { useState } from "react";
import { cn } from "@/lib/cn";

const STEPS = [
  ["1. הנכס", "מעלים תכנית פעם אחת ומקבלים פרופיל דיגיטלי עם כל החדרים."],
  ["2. בחירת חדר", "לוחצים על חדר בתכנית — המידות המאומתות נשלפות אוטומטית."],
  ["3. היקף ותמונות", "בוחרים עבודות, מעלים תמונות מצב קיים ומקבלים כתב כמויות ראשוני."],
  ["4. הצעות", "משווים הצעות על בסיס אחיד, עם הדגשת פריטים חסרים ומע״מ."],
  ["5. תחזית", "רואים תחזית עלות סופית בשלושה תרחישים ומנהלים את התקציב."],
];
export function JourneyDemo() {
  const [i, setI] = useState(0);
  return (
    <div className="mt-6 grid gap-4 md:grid-cols-[260px_1fr]">
      <div role="tablist" aria-label="שלבי המסע" className="flex gap-2 overflow-x-auto md:flex-col">{STEPS.map(([t], n) => <button key={t} role="tab" aria-selected={i === n} onClick={() => setI(n)} className={cn("whitespace-nowrap rounded-xl px-4 py-3 text-start text-sm font-semibold transition", i === n ? "bg-brand text-white" : "bg-canvas text-slate-600 hover:bg-brand-50")}>{t}</button>)}</div>
      <div role="tabpanel" className="flex min-h-40 items-center rounded-2xl bg-canvas p-8 text-lg font-medium text-navy-700">{STEPS[i][1]}</div>
    </div>
  );
}
