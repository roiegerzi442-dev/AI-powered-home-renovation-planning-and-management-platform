"use client";
import { use, useMemo, useState } from "react";
import { Info } from "lucide-react";
import { useStore } from "@/components/store";
import { useProject } from "@/lib/hooks/use-project";
import { ScenarioChart } from "@/components/charts";
import { Badge, Button, Card, CardTitle, LinkButton, Notice, Stat, TableWrap, Td, Th } from "@/components/ui";
import { cn } from "@/lib/cn";
import { SCENARIO_LABEL, type ScenarioId } from "@/lib/forecast";
import { forecastInputFor, scenariosFor, selectedQuote } from "@/lib/project-finance";
import { getAIProvider } from "@/lib/ai/provider";
import { formatILS } from "@/lib/money";
import type { Assumptions } from "@/lib/schemas";

const SLIDERS: { key: keyof Assumptions; label: string; min: number; max: number; step: number; fmt: (v: number) => string }[] = [
  { key: "contingencyPct", label: "רזרבה לבלת״מ", min: 0, max: 0.25, step: 0.01, fmt: (v) => `${Math.round(v * 100)}%` },
  { key: "priceDriftPct", label: "סטיית מחירים", min: 0, max: 0.15, step: 0.01, fmt: (v) => `${Math.round(v * 100)}%` },
  { key: "allowanceFactor", label: "מקדם הערכת עבודות חסרות", min: 0, max: 3, step: 0.1, fmt: (v) => `${v.toFixed(1)}×` },
  { key: "unclearFactor", label: "חלק מעבודה לא ברורה שנחשב כחסר", min: 0, max: 1, step: 0.05, fmt: (v) => `${Math.round(v * 100)}%` },
];

export default function ForecastPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { run } = useStore();
  const { project } = useProject(id);
  const [scn, setScn] = useState<ScenarioId>("expected");
  const [explain, setExplain] = useState<string[] | null>(null);
  const quote = project ? selectedQuote(project) : null;
  const scenarios = useMemo(() => (project && quote ? scenariosFor(project, quote) : null), [project, quote]);
  const others = useMemo(() => (project ? project.quotes.map((q) => ({ q, f: scenariosFor(project, q).expected })) : []), [project]);
  if (!project) return null;
  if (!quote || !scenarios) return (
    <Card className="space-y-3"><Notice tone="info" title="נדרשת בחירת הצעה">התחזית מחושבת על בסיס ההצעה שבחרתם. אפשר להתרשם מהתחזית של כל ההצעות כאן, ולבחור הצעה במסך ההשוואה.</Notice>
      {others.length > 0 && <ForecastCompare rows={others} budget={project.budgetAgorot} />}
      <LinkButton href={`/projects/${id}/quotes`}>למסך השוואת הצעות</LinkButton></Card>);
  const f = scenarios[scn];
  const a = project.assumptions;
  const input = forecastInputFor(project, quote);
  const setA = (p: Partial<Assumptions>) => run((r) => r.setAssumptions(id, { ...a, ...p }));

  return (
    <div className="space-y-6">
      <Notice tone="info" title="תחזית דטרמיניסטית">כל הסכומים מחושבים בקוד (לא על ידי AI). ההנחות להלן ניתנות לשינוי ומשפיעות מיידית. התחזית מבוססת על ההצעה: <b>{quote.contractorName}</b>.</Notice>
      <div className="flex gap-1 rounded-xl bg-surface p-1 shadow-card w-fit" role="tablist" aria-label="תרחישים">{(["optimistic", "expected", "high"] as ScenarioId[]).map((s) => <button key={s} role="tab" aria-selected={scn === s} data-testid={`scn-${s}`} onClick={() => setScn(s)} className={cn("rounded-lg px-4 py-2 text-sm font-semibold", scn === s ? "bg-brand text-on-brand" : "text-slate-600")}>{SCENARIO_LABEL[s]}</button>)}</div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="תקציב מקורי" value={formatILS(f.budget)} />
        <Stat label="הצעה שנבחרה (כולל מע״מ)" value={formatILS(f.quoteTotal)} />
        <Stat label="תחזית עלות סופית" value={<span data-testid="forecast-final">{formatILS(f.forecastFinal)}</span>} tone={f.status === "over" ? "danger" : f.status === "warning" ? "warning" : "success"} />
        <Stat label={f.overrun > 0 ? "חריגה צפויה" : "תקציב שנותר"} value={<span data-testid="forecast-remaining">{formatILS(f.overrun > 0 ? f.overrun : f.remaining)}</span>} tone={f.overrun > 0 ? "danger" : f.status === "warning" ? "warning" : "success"} sub={f.overrun > 0 ? "מעל התקציב" : f.status === "warning" ? "קרוב לתקציב" : "בתוך התקציב"} />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card><CardTitle>פירוט החישוב — {SCENARIO_LABEL[scn]}</CardTitle>
          <TableWrap><table className="w-full"><thead><tr><Th>רכיב</Th><Th>סכום</Th><Th>הערה</Th></tr></thead><tbody>
            {f.lines.map((l) => <tr key={l.label}><Td>{l.label}</Td><Td className="font-semibold"><span className="num">{formatILS(l.amount)}</span></Td><Td className="text-xs text-slate-500">{l.note}</Td></tr>)}
            <tr className="bg-brand-50"><Td className="font-extrabold">תחזית עלות סופית</Td><Td className="font-extrabold"><span className="num">{formatILS(f.forecastFinal)}</span></Td><Td /></tr>
            <tr><Td>שולם עד כה</Td><Td><span className="num">{formatILS(f.paid)}</span></Td><Td className="text-xs text-slate-500">לא מתווסף שוב לתחזית</Td></tr>
            <tr><Td>התחייבויות פתוחות</Td><Td><span className="num">{formatILS(f.outstanding)}</span></Td><Td /></tr></tbody></table></TableWrap>
          <p className="mt-2 flex gap-1 text-xs text-slate-500"><Info className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />הרזרבה מחושבת על ההצעה וההערכות בלבד — לא על שינויים מאושרים ולא על תשלומים (מניעת ספירה כפולה).</p></Card>
        <Card><CardTitle>תרחישים מול התקציב</CardTitle><ScenarioChart budget={project.budgetAgorot} data={(["optimistic", "expected", "high"] as ScenarioId[]).map((s) => ({ name: SCENARIO_LABEL[s], value: scenarios[s].forecastFinal / 100 }))} />
          <Button variant="secondary" className="mt-2" onClick={async () => setExplain(await getAIProvider().explainBudgetForecast({ forecast: f }))}>הסבר בעברית (תבנית)</Button>
          {explain && <ul className="mt-2 space-y-1 text-sm">{explain.map((t) => <li key={t}>• {t}</li>)}</ul>}</Card>
      </div>
      <Card><CardTitle>התאמת הנחות (תרחיש צפוי; האחרים נגזרים ממנו)</CardTitle>
        <div className="grid gap-5 sm:grid-cols-2">{SLIDERS.map((s) => (
          <label key={s.key} className="block text-sm"><span className="flex justify-between font-medium"><span>{s.label}</span><b className="num">{s.fmt(a[s.key])}</b></span>
            <input type="range" className="mt-2 w-full accent-brand" min={s.min} max={s.max} step={s.step} value={a[s.key]} onChange={(e) => setA({ [s.key]: Number(e.target.value) } as Partial<Assumptions>)} aria-label={s.label} data-testid={`slider-${s.key}`} /></label>))}</div>
        <p className="mt-3 text-xs text-slate-500">שינויים מאושרים: {formatILS(input.changeOrders.filter((c) => c.status === "approved").reduce((s, c) => s + c.amountAgorot, 0))} — מנוהלים בלשונית ״ניהול פרויקט״.</p></Card>
      <Card><CardTitle>למה ההצעה הזולה ביותר לא תמיד זולה בסוף?</CardTitle><ForecastCompare rows={others} budget={project.budgetAgorot} /></Card>
    </div>
  );
}

function ForecastCompare({ rows, budget }: { rows: { q: { id: string; contractorName: string }; f: { quoteTotal: number; allowance: number; forecastFinal: number } }[]; budget: number }) {
  const cheapest = [...rows].sort((a, b) => a.f.quoteTotal - b.f.quoteTotal)[0];
  return (
    <TableWrap><table className="w-full" data-testid="forecast-compare"><thead><tr><Th>קבלן</Th><Th>מחיר כולל מע״מ</Th><Th>הערכת עבודות חסרות</Th><Th>תחזית סופית (צפוי)</Th><Th>מול התקציב</Th></tr></thead><tbody>
      {rows.map(({ q, f }) => <tr key={q.id}><Td className="font-semibold">{q.contractorName}{cheapest?.q.id === q.id && <Badge tone="warning" className="ms-2">הזולה ביותר</Badge>}</Td><Td><span className="num">{formatILS(f.quoteTotal)}</span></Td><Td><span className="num">{formatILS(f.allowance)}</span></Td><Td className="font-bold"><span className="num">{formatILS(f.forecastFinal)}</span></Td>
        <Td className={f.forecastFinal > budget ? "text-danger font-semibold" : "text-success font-semibold"}>{f.forecastFinal > budget ? `חריגה ${formatILS(f.forecastFinal - budget)}` : `נותרו ${formatILS(budget - f.forecastFinal)}`}</Td></tr>)}</tbody></table></TableWrap>
  );
}
