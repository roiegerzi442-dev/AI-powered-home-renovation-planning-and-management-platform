"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { RoleGate } from "@/components/role-gate";
import { useStore } from "@/components/store";
import { Badge, Card, EmptyState, Notice, PageHeader, Spinner } from "@/components/ui";
import { getSupabase } from "@/lib/supabase/client";
import { photoUrls } from "@/lib/marketplace";
import { listAcceptedProjects, type AcceptedProject } from "@/lib/lifecycle-data";
import { FINISH_LABEL, WORK_LABEL, type FinishLevel, type WorkCategory } from "@/lib/schemas";

const STATUS: Record<string, string> = { active: "בביצוע", done: "הושלם", quotes: "בבחירת הצעה", planning: "בתכנון" };

function Project({ p, uid }: { p: AcceptedProject; uid: string }) {
  const sb = getSupabase();
  const [photos, setPhotos] = useState<string[]>([]);
  useEffect(() => { if (sb && p.payload?.photoPaths?.length) photoUrls(sb, p.payload.photoPaths).then(setPhotos).catch(() => undefined); }, [sb, p.payload]);
  const done = p.milestones.filter((m) => m.done).length;
  const pl = p.payload;
  return (
    <Card>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="flex-1 font-bold">{p.area ?? "פרויקט"} · {pl?.rooms.map((r) => r.name).join(", ")}</h3>
        <Badge tone={p.status === "done" ? "success" : "brand"}>{STATUS[p.status] ?? p.status}</Badge>
        <Link className="text-sm text-brand underline" href={`/messages?project=${p.project_id}&contractor=${uid}`}>הודעות עם בעל הנכס</Link>
      </div>
      {pl && <div className="mt-2 flex flex-wrap gap-1">{pl.categories.map((c) => <Badge key={c} tone="brand">{WORK_LABEL[c as WorkCategory] ?? c}</Badge>)}<Badge>{FINISH_LABEL[pl.finish as FinishLevel] ?? pl.finish}</Badge></div>}
      <p className="mt-2 text-xs text-slate-500">אושרה ב-{p.accepted_at.slice(0, 10)}{p.start_date ? ` · תחילה מתוכננת ${p.start_date}` : ""}{p.end_date ? ` · סיום מתוכנן ${p.end_date}` : ""}</p>
      {pl && pl.rooms.length > 0 && <ul className="mt-3 grid gap-1 text-sm sm:grid-cols-2">{pl.rooms.map((r, i) => <li key={i}>{r.name}: {r.areaSqm} מ״ר · היקף {r.perimeterM} מ׳ · גובה {r.ceilingHeightM} מ׳</li>)}</ul>}
      {pl?.notes && <p className="mt-2 text-sm"><b>הערות:</b> {pl.notes}</p>}
      <div className="mt-3"><p className="mb-1 text-sm font-bold">אבני דרך {p.milestones.length > 0 && <span className="font-normal text-slate-500">({done}/{p.milestones.length} הושלמו)</span>}</p>
        {p.milestones.length === 0 ? <p className="text-sm text-slate-400">בעל הנכס טרם הגדיר אבני דרך</p> : <ul className="space-y-1 text-sm">{p.milestones.map((m) => <li key={m.id} className="flex items-center gap-2"><span aria-hidden>{m.done ? "✅" : "⬜"}</span><span className={m.done ? "text-slate-400 line-through" : ""}>{m.title}</span>{m.due_date && <span className="text-xs text-slate-500">· {m.due_date}</span>}</li>)}</ul>}
        <p className="mt-1 text-xs text-slate-500">אבני הדרך מתעדכנות על ידי בעל הנכס. לעדכון או לשאלה, שלחו לו הודעה.</p></div>
      {photos.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{photos.map((u) => <a key={u} href={u} target="_blank" rel="noopener noreferrer"><img src={u} alt="תמונה מהפרויקט" className="h-20 w-20 rounded-lg object-cover" /></a>)}</div>}
    </Card>
  );
}

function List() {
  const { userId } = useStore();
  const sb = getSupabase();
  const [items, setItems] = useState<AcceptedProject[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (sb) listAcceptedProjects(sb).then(setItems).catch((e: Error) => setErr(e.message)); }, [sb]);
  return (
    <>
      <PageHeader title="פרויקטים שאושרו" subtitle="פרויקטים שבעל הנכס בחר בהצעה שלכם. מוצג רק מה שבעל הנכס שיתף בבקשה." />
      {err && <Notice tone="danger" className="mb-3">{err}</Notice>}
      {!items ? <Spinner /> : !items.length ? <EmptyState title="אין פרויקטים שאושרו עדיין" text="כשבעל נכס יבחר בהצעה שלכם, הפרויקט יופיע כאן ותקבלו התראה." /> : <div className="space-y-4">{items.map((p) => <Project key={p.quote_id} p={p} uid={userId!} />)}</div>}
    </>
  );
}
export default function Page() { return <RoleGate need="contractor"><List /></RoleGate>; }
