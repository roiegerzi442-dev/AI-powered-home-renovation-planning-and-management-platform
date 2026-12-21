import { boqTotals, generateBoq, itemRange } from "./boq";
import { compareQuotes, questionsForContractor } from "./quotes";
import { scenariosFor, selectedQuote } from "./project-finance";
import { formatILS, formatNumber, sum } from "./money";
import { invoiceTotal, reconcileInvoice } from "./invoice";
import type { Project, Property } from "./schemas";

/**
 * Rule-based project assistant. NO AI and NO network: it answers from the user's own project data with deterministic code.
 * Every line is tagged so the user can tell verified data from assumptions and suggestions.
 */
export type Basis = "verified" | "assumption" | "suggestion";
export type AssistantLine = { basis: Basis; text: string };
export type AssistantAnswer = { lines: AssistantLine[]; understood: boolean };

export const BASIS_LABEL: Record<Basis, string> = { verified: "מנתוני הפרויקט", assumption: "הנחה", suggestion: "הצעה" };
export const EXAMPLES = ["כמה צפוי לעלות השיפוץ?", 'כמה מ"ר ריצוף נדרשים?', "האם אני צפוי לחרוג מהתקציב?", "מה חסר בהצעות המחיר?", "איך אפשר להוזיל את השיפוץ?", "נסח לי שאלה לקבלן לגבי האיטום", "מה המידות של החדר?", "כמה שילמתי עד עכשיו?", "יש חריגות בחשבוניות?", "מה מצב אבני הדרך?"];

const L = (basis: Basis, text: string): AssistantLine => ({ basis, text });
const has = (q: string, ...words: string[]) => words.some((w) => q.includes(w));

export function answerQuestion(question: string, project: Project, property?: Property | null): AssistantAnswer {
  const q = question.replace(/[״"]/g, '"').toLowerCase();
  const boq = project.boq, t = boqTotals(boq);
  const quote = selectedQuote(project);
  const lines: AssistantLine[] = [];

  if (has(q, "שאלה", "נסח", "לשאול") && has(q, "קבלן")) {
    const topic = has(q, "איטום") ? "waterproofing" : has(q, "פסולת", "פינוי") ? "waste_removal" : has(q, "מע\"מ", "מעמ") ? "vat" : null;
    if (topic === "waterproofing") lines.push(L("suggestion", "האם ההצעה כוללת איטום מלא של הרצפה והקירות הרטובים, כולל בדיקת הצפה של 24 שעות ואחריות איטום בכתב? איזה חומר ושיטה (יריעה/ציפוי) ומה תקופת האחריות?"));
    else if (topic === "waste_removal") lines.push(L("suggestion", "האם פינוי הפסולת (מכולה והובלה) כלול במחיר? אם לא, מה העלות הנוספת?"));
    else if (topic === "vat") lines.push(L("suggestion", 'האם המחיר כולל מע"מ? נא לאשר בכתב את הסכום הסופי לתשלום.'));
    else if (project.quotes.length) for (const x of questionsForContractor(quote ?? project.quotes[0], boq).slice(0, 4)) lines.push(L("suggestion", x));
    else lines.push(L("suggestion", "מה כלול בהצעה ומה לא? מהם החומרים והמפרט, האחריות, לוח התשלומים ומשך העבודה?"));
    return { lines, understood: true };
  }

  if (has(q, "מידות", "שטח החדר", "גובה", "היקף")) {
    for (const s of project.snapshot) lines.push(L("verified", `${s.name}: ${s.lengthM}×${s.widthM} מ׳, שטח ${formatNumber(s.areaSqm)} מ"ר, היקף ${formatNumber(s.perimeterM)} מ׳, גובה תקרה ${s.ceilingHeightM} מ׳, קירות נטו ${formatNumber(s.netWallSqm)} מ"ר${s.verification === "verified" ? "" : " (מידות שטרם אומתו)"}`));
    lines.push(L("assumption", "המידות הן צילום המצב שנשמר בעת יצירת הפרויקט, ולא משתנות עם עדכוני הנכס."));
    return { lines, understood: true };
  }

  if (has(q, "ריצוף", "אריחים") && has(q, "מ\"ר", "מטר", "כמה")) {
    const f = boq.find((i) => i.key === "floor_tiling"), w = boq.find((i) => i.key === "wall_tiling");
    if (!f && !w) lines.push(L("assumption", "בכתב הכמויות אין עדיין פריט ריצוף או חיפוי."));
    if (f) lines.push(L("verified", `ריצוף רצפה: ${formatNumber(f.quantity)} מ"ר נטו, וכ-${formatNumber(f.materialQuantity ?? f.quantity)} מ"ר לרכישה כולל פחת ${Math.round(f.wastePct * 100)}% (הפחת חל על החומר בלבד).`));
    if (w) lines.push(L("verified", `חיפוי קירות: ${formatNumber(w.quantity)} מ"ר נטו (היקף × גובה פחות פתחים), וכ-${formatNumber(w.materialQuantity ?? w.quantity)} מ"ר לרכישה כולל פחת.`));
    lines.push(L("suggestion", "הכמויות מחושבות ממידות הנכס. לפני הזמנת אריחים כדאי לאשר מידות מול בעל המקצוע."));
    return { lines, understood: true };
  }

  if (has(q, "שולם", "שילמתי", "תשלומים", "תשלום", "חשבונית", "חשבוניות", "שינויים", "שינוי בהיקף", "אבני דרך", "אבני הדרך", "אבן דרך", "אבן הדרך", "לוח זמנים")) {
    const paid = sum(project.payments.map((p) => p.amountAgorot));
    const approved = project.changeOrders.filter((c) => c.status === "approved"), pending = project.changeOrders.filter((c) => c.status === "pending");
    if (has(q, "חשבונית", "חשבוניות")) {
      const saved = project.invoices ?? [];
      if (!saved.length) lines.push(L("assumption", "לא נשמרו עדיין חשבוניות בפרויקט. אפשר לייבא חשבונית במסך הניהול; היא משפיעה על הכספים רק אחרי אישור."));
      for (const inv of saved) {
        lines.push(L("verified", `חשבונית מ-${inv.createdAt.slice(0, 10)}: ${formatILS(invoiceTotal(inv))} כולל מע"מ (${inv.lines.length} שורות).`));
        if (quote) {
          const r = reconcileInvoice({ ...inv, contractor: quote.contractorName }, quote, project.changeOrders);
          if (r.flagged.length) lines.push(L("verified", `חריגות מול החוזה: ${r.flagged.map((l) => l.description).join(", ")} — תוספת לא מאושרת של ${formatILS(r.unapprovedExtra)}.`));
        }
      }
      if (saved.length && quote) lines.push(L("suggestion", "שורה שמסומנת כחריגה או כלא בחוזה: בקשו הסבר בכתב, או אשרו אותה כשינוי בהיקף לפני תשלום."));
      return { lines, understood: true };
    }
    if (has(q, "שינויים", "שינוי בהיקף")) {
      if (!project.changeOrders.length) lines.push(L("assumption", "אין שינויים בהיקף בפרויקט."));
      if (approved.length) lines.push(L("verified", `שינויים שאושרו: ${approved.map((c) => `${c.title} (${formatILS(c.amountAgorot)})`).join(", ")}; סך ${formatILS(sum(approved.map((c) => c.amountAgorot)))}.`));
      if (pending.length) lines.push(L("verified", `ממתינים לאישור: ${pending.map((c) => c.title).join(", ")}. רק שינוי שאושר נכנס לתחזית התקציב.`));
      return { lines, understood: true };
    }
    if (has(q, "אבני דרך", "אבני הדרך", "אבן דרך", "אבן הדרך", "לוח זמנים")) {
      const open = project.milestones.filter((m) => !m.done).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
      if (!project.milestones.length) lines.push(L("assumption", "לא הוגדרו אבני דרך. אפשר להוסיף אותן במסך הניהול."));
      else {
        lines.push(L("verified", `${project.milestones.length - open.length} מתוך ${project.milestones.length} אבני דרך הושלמו.`));
        if (open[0]) lines.push(L("verified", `אבן הדרך הבאה: ${open[0].title}, ליעד ${open[0].dueDate}.`));
      }
      return { lines, understood: true };
    }
    lines.push(L("verified", `שולם עד כה: ${formatILS(paid)} (${project.payments.length} תשלומים).`));
    if (quote) {
      const f = scenariosFor(project, quote);
      lines.push(L("assumption", `בתרחיש הצפוי העלות הסופית ${formatILS(f.expected.forecastFinal)}, כלומר נותר לשלם כ-${formatILS(Math.max(0, f.expected.forecastFinal - paid))}.`));
    }
    lines.push(L("suggestion", "קשרו תשלומים להתקדמות בפועל ולאבני דרך שהושלמו, ואל תשלמו מראש על עבודה שטרם בוצעה."));
    return { lines, understood: true };
  }

  if (has(q, "חריג", "תקציב", "אחרי הכול", "סופי")) {
    lines.push(L("verified", `התקציב שהוגדר: ${formatILS(project.budgetAgorot)}.`));
    if (quote) {
      const f = scenariosFor(project, quote);
      lines.push(L("assumption", `בהצעה שבחרתם (${quote.contractorName}): תחזית צפויה ${formatILS(f.expected.forecastFinal)} (טווח ${formatILS(f.optimistic.forecastFinal)} – ${formatILS(f.high.forecastFinal)}).`));
      lines.push(L("verified", f.expected.overrun > 0 ? `בתרחיש הצפוי יש חריגה של ${formatILS(f.expected.overrun)}.` : `בתרחיש הצפוי נשארים ${formatILS(f.expected.remaining)} מהתקציב.`));
    } else if (project.quotes.length) {
      const c = compareQuotes(project.quotes, boq, { unclearFactor: project.assumptions.unclearFactor });
      for (const x of project.quotes) lines.push(L("assumption", `${x.contractorName}: עלות מנורמלת (כולל מע"מ ועבודות חסרות) ${formatILS(c.adjusted[x.id])} — ${c.adjusted[x.id] > project.budgetAgorot ? "מעל התקציב" : "בתוך התקציב"}.`));
      lines.push(L("suggestion", "בחרו הצעה במסך ההשוואה כדי לקבל תחזית מלאה עם תרחישים."));
    } else lines.push(L("assumption", `ללא הצעות, אומדן כתב הכמויות הוא ${formatILS(t.minInclVat)} – ${formatILS(t.maxInclVat)} כולל מע"מ (מחירי דמו להמחשה).`));
    return { lines, understood: true };
  }

  if (has(q, "חסר", "הצעות", "הצעה")) {
    if (!project.quotes.length) { lines.push(L("assumption", "אין עדיין הצעות בפרויקט.")); return { lines, understood: true }; }
    const c = compareQuotes(project.quotes, boq, { unclearFactor: project.assumptions.unclearFactor });
    for (const x of project.quotes) {
      const a = c.analyses[x.id];
      const miss = a.missingKeys.map((k) => boq.find((b) => b.key === k)?.category ?? k), unclear = a.unclearKeys.map((k) => boq.find((b) => b.key === k)?.category ?? k);
      lines.push(L("verified", `${x.contractorName}: ${miss.length ? `חסר — ${miss.join(", ")}` : "אין פריטים חסרים"}${unclear.length ? `; לא ברור — ${unclear.join(", ")}` : ""}.`));
      if (miss.length) lines.push(L("assumption", `הוערכה תוספת של ${formatILS(a.allowanceInclVat)} כולל מע"מ (עבודה חסרה אינה עלות אפס).`));
    }
    return { lines, understood: true };
  }

  if (has(q, "להוזיל", "לחסוך", "זול", "חיסכון")) {
    const eco = boqTotals(generateBoq(project.snapshot, project.scope, "economy", "assistant")), cur = project.finish;
    if (cur !== "economy") lines.push(L("assumption", `מעבר לרמת גימור חסכונית מוריד את אמצע האומדן מ-${formatILS(t.midInclVat)} ל-${formatILS(eco.midInclVat)} כולל מע"מ (מחירי דמו, הערכה בלבד).`));
    const big = [...boq].sort((a, b) => itemRange(b).mid - itemRange(a).mid).slice(0, 3);
    lines.push(L("verified", `שלושת הסעיפים היקרים בכתב הכמויות: ${big.map((b) => `${b.category} (${formatILS(itemRange(b).mid)})`).join(", ")}.`));
    lines.push(L("suggestion", "בקשו ממספר קבלנים הצעה על אותו כתב כמויות, ובקשו הבהרה על חומרים/מפרט לפני שמורידים איטום או פינוי — אלה פריטים שחיסכון בהם מתברר כיקר."));
    lines.push(L("suggestion", "שמירה על כלים סניטריים וארון קיימים (אם תקינים) יכולה לצמצם עלות, בכפוף לבדיקה."));
    return { lines, understood: true };
  }

  if (has(q, "עלות", "עול", "מחיר", "כמה") ) {
    lines.push(L("verified", `אומדן כתב הכמויות: ${formatILS(t.minInclVat)} – ${formatILS(t.maxInclVat)} כולל מע"מ (אמצע ${formatILS(t.midInclVat)}).`));
    lines.push(L("assumption", "המחירים הם נתוני דמו להמחשה ואינם מחירי שוק מאומתים; פריטי אינסטלציה וחשמל הם סכומים פאושליים משוערים."));
    if (project.quotes.length) lines.push(L("suggestion", "להערכה מדויקת יותר השוו הצעות אמיתיות על אותו כתב כמויות."));
    return { lines, understood: true };
  }

  void property;
  return { lines: [L("suggestion", "לא הבנתי את השאלה. העוזר מבוסס כללים ועונה על נושאים מסוימים בלבד — נסו אחת מהשאלות שבדוגמאות.")], understood: false };
}
