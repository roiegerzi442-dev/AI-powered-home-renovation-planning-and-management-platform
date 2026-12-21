import type { PhotoAnalysis } from "./schemas";

/**
 * Existing-condition record, filled in by the user (no AI). Deterministic mapping from what the user observed to
 * "needs a professional" warnings. It never diagnoses hidden defects: it only tells the user what to have inspected.
 */
export const CONDITION_ITEMS = [
  { id: "old_tiles", label: "ריצוף וחיפוי ישנים שיש לפרק", inspect: null },
  { id: "old_fixtures", label: "כלים סניטריים ישנים שיוחלפו", inspect: null },
  { id: "moisture", label: "סימני רטיבות, עובש או כתמי מים", inspect: "מקור הרטיבות ומצב האיטום הקיים (בדיקת איש מקצוע/איטומאי לפני תמחור)" },
  { id: "cracks", label: "סדקים בקירות, בתקרה או בטיח", inspect: "מקור הסדקים והאם הם קונסטרוקטיביים (מהנדס/בודק)" },
  { id: "pipes", label: "צנרת חלודה, ברזים מטפטפים או לחץ מים נמוך", inspect: "מצב צנרת המים והביוב (אינסטלטור)" },
  { id: "wiring", label: "חיווט או לוח חשמל ישנים, ללא הארקה/מפסק פחת", inspect: "תקינות מערכת החשמל וההארקה (חשמלאי בודק)" },
  { id: "drain", label: "מים נשארים ברצפה (שיפוע לקוי או ניקוז סתום)", inspect: "שיפועים וניקוז (בודק איטום)" },
  { id: "walls", label: "מתוכנן שינוי קירות, פתחים או הזזת נקודות מים", inspect: "היתר/אישור מהנדס אם נוגעים בקירות נושאים או בתשתיות משותפות" },
] as const;

export function buildConditionReport(checked: string[], opts: { constructionYear?: number; photoCount: number }): PhotoAnalysis {
  const picked = CONDITION_ITEMS.filter((i) => checked.includes(i.id));
  const inspection: string[] = picked.flatMap((i) => (i.inspect ? [i.inspect] : []));
  if (opts.constructionYear && opts.constructionYear < 1980) inspection.push("בניין שנבנה לפני 1980: מומלץ לבדוק צנרת ברזל/עופרת וחומרים ישנים לפני פירוק");
  inspection.push("תמונות אינן מספיקות לקביעת מצב איטום, צנרת וחיווט סמויים — אלה דורשים בדיקה באתר");
  return {
    simulated: false, model: "רשימת בדיקה ידנית (ללא AI)",
    observations: [
      ...picked.map((i) => ({ text: i.label, confidence: "high" as const })),
      { text: opts.photoCount ? `צורפו ${opts.photoCount} תמונות מצב קיים לתיעוד` : "לא צורפו תמונות מצב קיים", confidence: "high" as const },
    ],
    needsProfessionalInspection: [...new Set(inspection)],
    disclaimer: "הסיכום מבוסס על מה שסימנתם. הוא אינו ניתוח של התמונות ואינו מאבחן ליקויים נסתרים.",
  };
}
