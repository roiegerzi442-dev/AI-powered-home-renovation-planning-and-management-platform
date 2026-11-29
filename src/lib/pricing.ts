/** Configurable pricing. ILLUSTRATIVE, UNVALIDATED business assumptions. No live payment collection in the MVP. */
export const PRICING_PLANS = [
  { id: "basic", name: "Basic", price: "חינם", unit: "", audience: "owner", features: ["פרופיל נכס אחד", "אחסון תכנית קומה", "מחשבון שיפוצים בסיסי"] },
  { id: "pro", name: "RenovAI Pro", price: "₪99", unit: "לפרויקט", audience: "owner", highlight: true, features: ["ניתוח תמונות", "כתב כמויות", "השוואת הצעות", "תחזית תקציב", "דוח PDF"] },
  { id: "premium", name: "RenovAI Premium", price: "₪199", unit: "לפרויקט", audience: "owner", features: ["כל יכולות Pro", "ניהול פרויקט", "ניתוח חשבוניות", "מעקב תקציב", "עוזר AI"] },
  { id: "contractor", name: "Contractor Pro", price: "₪149", unit: "לחודש", audience: "contractor", features: ["פרופיל עסקי", "בקשות הצעה רלוונטיות", "מחולל הצעות מחיר", "ניהול פרויקטים"] },
] as const;
