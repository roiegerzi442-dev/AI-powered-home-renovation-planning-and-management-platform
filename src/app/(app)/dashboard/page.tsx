"use client";
import Link from "next/link";
import { AlertTriangle, Building2, CalendarClock, Sparkles } from "lucide-react";
import { useStore } from "@/components/store";
import { BudgetChart } from "@/components/charts";
import { Badge, Card, CardTitle, EmptyState, LinkButton, PageHeader, Stat } from "@/components/ui";
import { scenariosFor, selectedQuote } from "@/lib/project-finance";
import { formatILS, sum } from "@/lib/money";

export default function Dashboard() {
  const { state } = useStore();
  const active = state.projects.filter((p) => p.status !== "done");
  const rows = active.map((p) => { const q = selectedQuote(p); return { p, f: q ? scenariosFor(p, q).expected : null, q }; });
  const budget = sum(active.map((p) => p.budgetAgorot));
  const paid = sum(active.flatMap((p) => p.payments.map((x) => x.amountAgorot)));
  const forecast = sum(rows.map((r) => (r.f ? r.f.forecastFinal : r.p.budgetAgorot)));
  const withForecast = rows.filter((r) => r.f);
  const pendingQuotes = active.filter((p) => p.quotes.length && !p.selectedQuoteId);
  const alerts = withForecast.filter((r) => r.f!.status !== "ok");
  const milestones = active.flatMap((p) => p.milestones.filter((m) => !m.done).map((m) => ({ ...m, project: p.name }))).sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(0, 4);
  return (
    <>
      <PageHeader title="שלום, בעלי הדירה 👋" subtitle="סקירה של הנכסים, הפרויקטים והתקציב שלך." actions={<LinkButton href="/projects/new">שיפוץ חדש</LinkButton>} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="הנכסים שלי" value={state.properties.length} sub={`${state.properties.reduce((s, p) => s + p.rooms.length, 0)} חללים`} />
        <Stat label="פרויקטים פעילים" value={active.length} sub={`${pendingQuotes.length} ממתינים לבחירת הצעה`} />
        <Stat label="סך תקציב שיפוצים" value={formatILS(budget)} sub={`שולם בפועל ${formatILS(paid)}`} />
        <Stat label="תחזית עלות סופית" value={formatILS(forecast)} tone={forecast > budget ? "danger" : "success"} sub={withForecast.length < rows.length ? "כולל פרויקטים ללא הצעה שנבחרה (לפי תקציב)" : "תרחיש צפוי"} />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2"><CardTitle>תקציב מול תחזית לפי פרויקט</CardTitle>
          {rows.length ? <BudgetChart data={rows.map((r) => ({ name: r.p.name.slice(0, 18), budget: r.p.budgetAgorot / 100, forecast: (r.f ? r.f.forecastFinal : r.p.budgetAgorot) / 100 }))} /> : <EmptyState title="אין פרויקטים" />}</Card>
        <Card><CardTitle><AlertTriangle className="me-1 inline h-4 w-4 text-warning" aria-hidden />התראות תקציב</CardTitle>
          {alerts.length ? <ul className="space-y-2 text-sm">{alerts.map((r) => <li key={r.p.id} className="rounded-lg bg-danger-50 p-2"><b>{r.p.name}</b><br />{r.f!.status === "over" ? `חריגה צפויה של ${formatILS(r.f!.overrun)}` : "קרוב לתקרת התקציב"} <span className="text-xs text-slate-500">({r.q?.contractorName})</span></li>)}</ul> : <p className="text-sm text-slate-500">{withForecast.length ? "אין חריגות צפויות." : "בחרו הצעה כדי לקבל תחזית והתראות."}</p>}</Card>
        <Card><CardTitle><CalendarClock className="me-1 inline h-4 w-4 text-brand" aria-hidden />אבני דרך קרובות</CardTitle>{milestones.length ? <ul className="space-y-2 text-sm">{milestones.map((m) => <li key={m.id} className="flex justify-between"><span>{m.title}<br /><span className="text-xs text-slate-500">{m.project}</span></span><Badge>{m.dueDate}</Badge></li>)}</ul> : <p className="text-sm text-slate-500">אין אבני דרך קרובות.</p>}</Card>
        <Card><CardTitle><Building2 className="me-1 inline h-4 w-4 text-brand" aria-hidden />הנכסים שלי</CardTitle><ul className="space-y-2 text-sm">{state.properties.map((p) => <li key={p.id}><Link className="font-semibold text-brand hover:underline" href={`/properties/${p.id}`}>{p.name}</Link><br /><span className="text-xs text-slate-500">{p.totalAreaSqm} מ״ר · {p.rooms.length} חללים</span></li>)}</ul></Card>
        <Card><CardTitle><Sparkles className="me-1 inline h-4 w-4 text-brand" aria-hidden />תובנות</CardTitle>
          <ul className="space-y-2 text-sm text-slate-700">{pendingQuotes.map((p) => <li key={p.id}>• ל־{p.name} יש {p.quotes.length} הצעות שממתינות לבחירה. <Link className="text-brand underline" href={`/projects/${p.id}/quotes`}>להשוואה</Link></li>)}{active.some((p) => p.boq.some((b) => b.verification === "needs_confirmation")) && <li>• יש פריטים בכתב כמויות הדורשים אישורך.</li>}{!pendingQuotes.length && <li>• אין תובנות כרגע.</li>}</ul>
          <p className="mt-2 text-[11px] text-slate-400">תובנות מבוססות כללים על נתוני הפרויקט (לא AI חי).</p></Card>
      </div>
    </>
  );
}
