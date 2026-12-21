import { Badge } from "./ui";
import type { PhotoAnalysis } from "@/lib/schemas";

export function Analysis({ a }: { a: PhotoAnalysis }) {
  return (
    <div className="mt-4 space-y-3" data-testid="analysis-result">
      {a.simulated ? <Badge tone="warning">תוצאה מדומה — לא ניתוח AI אמיתי</Badge> : <Badge tone="brand">סימון ידני — ללא AI</Badge>}
      <ul className="space-y-1 text-sm">{a.observations.map((o, i) => <li key={i} className="flex items-start gap-2"><Badge tone={o.confidence === "high" ? "success" : o.confidence === "medium" ? "warning" : "neutral"}>{o.confidence === "high" ? "גבוה" : o.confidence === "medium" ? "בינוני" : "נמוך"}</Badge>{o.text}</li>)}</ul>
      <div><p className="text-sm font-bold">נדרשת בדיקת איש מקצוע:</p><ul className="list-disc ps-5 text-sm">{a.needsProfessionalInspection.map((x) => <li key={x}>{x}</li>)}</ul></div>
      <p className="text-xs text-slate-500">{a.disclaimer}</p>
    </div>
  );
}

