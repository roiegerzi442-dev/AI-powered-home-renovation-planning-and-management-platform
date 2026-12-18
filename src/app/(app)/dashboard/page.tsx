"use client";
import Link from "next/link";
import dynamic from "next/dynamic";
import { AlertTriangle, ArrowLeft, Building2, CalendarClock, Maximize2, Sparkles, Wallet } from "lucide-react";
import { useStore } from "@/components/store";
import { BudgetChart } from "@/components/charts";
import { Badge, Card, CardTitle, EmptyState, LinkButton, PageHeader, Stat } from "@/components/ui";
import { scenariosFor, selectedQuote } from "@/lib/project-finance";
import { formatILS, sum } from "@/lib/money";

const House3D = dynamic(() => import("@/components/house-3d").then((m) => m.House3D), { ssr: false, loading: () => <div className="grid h-full min-h-[320px] place-items-center text-sm text-slate-500">טוען הדמיה…</div> });

/** Circular progress (done / total). */
function Ring({ pct, label }: { pct: number; label: string }) {
  const r = 42, c = 2 * Math.PI * r;
  return (
    <div className="relative grid h-28 w-28 shrink-0 place-items-center" role="img" aria-label={`${label}: ${pct}%`}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90"><circle cx="50" cy="50" r={r} fill="none" strokeWidth="9" stroke="rgb(var(--slate-200))" /><circle cx="50" cy="50" r={r} fill="none" strokeWidth="9" strokeLinecap="round" stroke="rgb(var(--brand))" strokeDasharray={`${(pct / 100) * c} ${c}`} style={{ filter: "drop-shadow(0 0 6px rgb(var(--brand) / .6))" }} /></svg>
      <span className="text-2xl font-extrabold text-ink">{pct}%</span>
    </div>
  );
}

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
  const home = state.properties.find((p) => p.rooms.length) ?? state.properties[0];
  const allMs = active.flatMap((p) => p.milestones);
  const pct = allMs.length ? Math.round((allMs.filter((m) => m.done).length / allMs.length) * 100) : 0;
  const hero = home && (
    <section aria-label="הדמיית הבית" className="mb-6 grid gap-4 lg:grid-cols-12">
      <Card className="relative overflow-hidden p-0 lg:col-span-8">
        <div className="absolute inset-x-0 top-0 z-10 flex flex-wrap items-start justify-between gap-2 p-4">
          <div><h2 className="text-lg font-extrabold text-ink">{home.name}</h2><p className="text-xs text-slate-500">{home.totalAreaSqm} מ״ר · {home.rooms.length} חללים</p></div>
          <Badge tone="neutral">הדמיה תלת־ממדית</Badge>
        </div>
        <div className="h-[420px] sm:h-[480px]">{home.rooms.length ? <House3D rooms={home.rooms} plan={home.plan} selectedIds={[]} onSelect={() => undefined} showcase /> : <div className="grid h-full place-items-center p-6 text-center text-sm text-slate-500">הוסיפו חדרים לנכס כדי לראות את ההדמיה שלו.</div>}</div>
        <div className="flex flex-wrap gap-2 border-t border-slate-200 p-3">
          {home.rooms.slice(0, 7).map((r) => <span key={r.id} className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs"><b className="text-ink">{r.name}</b> <span className="text-slate-500">· {r.areaSqm} מ״ר</span></span>)}
        </div>
        <p className="px-4 pb-3 text-[11px] text-slate-400">ההדמיה מופקת אוטומטית מהחדרים השמורים (מועמדים עד לאימות) ואינה מדידה. סיבוב אוטומטי; לתצוגה אינטראקטיבית מלאה היכנסו לנכס.</p>
      </Card>
      <div className="grid gap-4 lg:col-span-4">
        <Card className="animate-rise"><div className="flex items-center gap-2 text-xs font-medium text-slate-500"><Wallet className="h-4 w-4 text-brand" aria-hidden />{withForecast.length ? "תחזית עלות שיפוץ" : "תקציב שיפוצים"}</div>
          <p className="mt-1 text-3xl font-extrabold text-ink"><span className="num">{formatILS(forecast)}</span></p>
          <p className="mt-1 text-xs text-slate-500">{withForecast.length ? `תקציב ${formatILS(budget)} · ${forecast > budget ? "חריגה צפויה" : "בתוך התקציב"}` : "תחזית תוצג לאחר בחירת הצעה"}</p>
          <LinkButton href="/projects" variant="secondary" size="sm" className="mt-3">פירוט עלויות <ArrowLeft className="h-4 w-4" aria-hidden /></LinkButton></Card>
        <Card className="animate-rise"><CardTitle>התקדמות השיפוץ</CardTitle>
          <div className="flex items-center gap-4"><Ring pct={pct} label="התקדמות אבני דרך" /><p className="text-sm text-slate-600">{allMs.length ? `${allMs.filter((m) => m.done).length} מתוך ${allMs.length} אבני דרך הושלמו` : "עדיין לא הוגדרו אבני דרך."}</p></div></Card>
        <Card className="animate-rise"><CardTitle><Maximize2 className="me-1 inline h-4 w-4 text-brand" aria-hidden />הנכס</CardTitle>
          <LinkButton href={`/properties/${home.id}`} size="sm">לצפייה מלאה בנכס</LinkButton> <LinkButton href="/projects/new" variant="secondary" size="sm">שיפוץ חדש</LinkButton></Card>
      </div>
    </section>
  );
  return (
    <>
      <PageHeader title="שלום, בעלי הדירה 👋" subtitle="סקירה של הנכסים, הפרויקטים והתקציב שלך." actions={<LinkButton href="/projects/new">שיפוץ חדש</LinkButton>} />
      {hero}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="הנכסים שלי" value={state.properties.length} sub={`${state.properties.reduce((s, p) => s + p.rooms.length, 0)} חללים`} />
        <Stat label="פרויקטים פעילים" value={active.length} sub={`${pendingQuotes.length} ממתינים לבחירת הצעה`} />
        <Stat label="סך תקציב שיפוצים" value={formatILS(budget)} sub={`שולם בפועל ${formatILS(paid)}`} />
        <Stat label="תחזית עלות סופית" value={withForecast.length ? formatILS(forecast) : "—"} tone={withForecast.length ? (forecast > budget ? "danger" : "success") : undefined} sub={!withForecast.length ? "ממתינה לבחירת הצעה" : withForecast.length < rows.length ? "כולל תקציב לפרויקטים ללא הצעה נבחרת" : "תרחיש צפוי"} />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2"><CardTitle>תקציב מול תחזית לפי פרויקט</CardTitle>
          {rows.length ? <BudgetChart data={rows.map((r) => ({ name: r.p.name.slice(0, 18), budget: r.p.budgetAgorot / 100, forecast: r.f ? r.f.forecastFinal / 100 : null }))} /> : <EmptyState title="אין פרויקטים" />}</Card>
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
