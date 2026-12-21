"use client";
import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, ArrowLeft, Camera, Check, ImagePlus, Sparkles, Trash2, ChevronUp, ChevronDown } from "lucide-react";
import { useStore } from "@/components/store";
import { FloorPlan } from "@/components/floor-plan";
import { Badge, Button, Card, EmptyState, Field, Input, Notice, PageHeader, Spinner, TableWrap, Td, Textarea, Th } from "@/components/ui";
import { cn } from "@/lib/cn";
import { priceGeneratedBoq } from "@/lib/catalog";
import { usePriceList } from "@/lib/hooks/use-price-list";
import { boqTotals, generateBoq, moveItem } from "@/lib/boq";
import { demoPhotoDataUrl, snapshotRoom } from "@/lib/demo-data";
import { CONDITION_ITEMS, buildConditionReport } from "@/lib/condition";
import { MAX_PHOTO_BYTES, PHOTO_TYPES, imageToDataUrl, validateUpload } from "@/lib/files";
import { Analysis } from "@/components/analysis";
import { FINISH_LABEL, FINISH_LEVELS, WORK_CATEGORIES, WORK_LABEL } from "@/lib/schemas";
import { formatILS, formatNumber, ils } from "@/lib/money";
import type { WizardDraft } from "@/lib/repository/types";

const STEPS = ["נכס", "חדרים", "היקף עבודה", "תמונות", "מצב קיים", "תקציב וגימור", "סקירה"];
const emptyDraft = (): WizardDraft => ({ step: 0, propertyId: null, roomIds: [], scope: [], notes: "", photos: [], finish: "standard", budgetShekels: 35000, startDate: "", endDate: "", name: "", analysis: null, condition: [] });

function Wizard() {
  const { state, run, mode } = useStore();
  const router = useRouter();
  const catalog = usePriceList(mode === "cloud");
  const qs = useSearchParams();
  const [d, setD] = useState<WizardDraft>(() => {
    const qp = qs.get("property"), qr = qs.get("room");
    if (qp) return { ...emptyDraft(), propertyId: qp, roomIds: qr ? [qr] : [], step: qr ? 2 : 1 };
    return state.wizard ?? emptyDraft();
  });
  const [error, setError] = useState<string | null>(null);
    const property = state.properties.find((p) => p.id === d.propertyId) ?? null;
  const patch = (p: Partial<WizardDraft>) => setD((x) => ({ ...x, ...p }));

  useEffect(() => { run((r) => r.saveWizard(d)); }, [d, run]);

  const rooms = useMemo(() => property?.rooms.filter((r) => d.roomIds.includes(r.id)) ?? [], [property, d.roomIds]);
  const snapshots = useMemo(() => rooms.map((r) => snapshotRoom(r)), [rooms]);
  const boqPreview = useMemo(() => {
    if (!snapshots.length || !d.scope.length) return [];
    const items = generateBoq(snapshots, d.scope, d.finish, "preview");
    return catalog.items ? priceGeneratedBoq(items, catalog.items) : items;
  }, [snapshots, d.scope, d.finish, catalog.items]);
  const totals = boqTotals(boqPreview);
  const budget = ils(d.budgetShekels || 0);

  const canNext = [!!property, rooms.length > 0, d.scope.length > 0, true, true, d.budgetShekels > 0, true][d.step];
  const go = (n: number) => { setError(null); patch({ step: Math.max(0, Math.min(STEPS.length - 1, n)) }); };

  async function addFiles(files: FileList | null, kind: "current" | "inspiration") {
    if (!files) return;
    setError(null);
    for (const f of Array.from(files)) {
      const v = validateUpload(f, PHOTO_TYPES, MAX_PHOTO_BYTES);
      if (!v.ok) { setError(`${f.name}: ${v.error}`); continue; }
      try { const dataUrl = await imageToDataUrl(f, 900, 0.7); setD((x) => ({ ...x, analysis: null, photos: [...x.photos, { id: `ph-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, kind, label: f.name.replace(/\.[^.]+$/, ""), dataUrl }] })); }
      catch (e) { setError((e as Error).message); }
    }
  }
  const addDemo = (kind: "current" | "inspiration") => setD((x) => ({ ...x, analysis: null, photos: [...x.photos, { id: `ph-${Date.now()}`, kind, label: kind === "current" ? "מצב קיים (דמו)" : "השראה (דמו)", dataUrl: demoPhotoDataUrl(kind === "current" ? "תמונת דמו – מצב קיים" : "תמונת דמו – השראה") }] }));

  const toggleCondition = (id: string) => {
    const cond = (d.condition ?? []).includes(id) ? (d.condition ?? []).filter((x) => x !== id) : [...(d.condition ?? []), id];
    patch({ condition: cond, analysis: buildConditionReport(cond, { constructionYear: property?.constructionYear, photoCount: d.photos.filter((p) => p.kind === "current").length }) });
  };

  function create() {
    try {
      if (mode === "cloud" && !catalog.items) throw new Error("יש לטעון את המחירון הארצי לפני יצירת הפרויקט");
      const p = run((r) => r.createProject({ propertyId: d.propertyId!, roomIds: d.roomIds, scope: d.scope, notes: d.notes, photos: d.photos, finish: d.finish, budgetAgorot: budget, startDate: d.startDate, endDate: d.endDate, name: d.name, analysis: d.analysis, catalog: catalog.items ?? undefined }));
      router.push(`/projects/${p.id}/boq`);
    } catch (e) { setError((e as Error).message); }
  }

  const list = (kind: "current" | "inspiration") => d.photos.map((p, i) => ({ p, i })).filter((x) => x.p.kind === kind);
  const photoZone = (kind: "current" | "inspiration", title: string, hint: string) => (
    <Card>
      <h3 className="font-bold">{title}</h3><p className="mb-3 text-xs text-slate-500">{hint}</p>
      <div className="mb-3 flex flex-wrap gap-2">
        <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-surface px-4 text-sm font-semibold hover:bg-slate-50 focus-within:ring-2 focus-within:ring-brand"><ImagePlus className="h-4 w-4" aria-hidden />העלאת תמונות
          <input type="file" accept="image/png,image/jpeg,image/webp" multiple className="sr-only" data-testid={`upload-${kind}`} onChange={(e) => { addFiles(e.target.files, kind); e.target.value = ""; }} /></label>
        <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-surface px-4 text-sm font-semibold hover:bg-slate-50 focus-within:ring-2 focus-within:ring-brand sm:hidden"><Camera className="h-4 w-4" aria-hidden />צילום
          <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => { addFiles(e.target.files, kind); e.target.value = ""; }} /></label>
        {mode === "demo" && <Button variant="soft" onClick={() => addDemo(kind)} data-testid={`demo-photo-${kind}`}>טעינת תמונת דמו</Button>}
      </div>
      <div onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); addFiles(e.dataTransfer.files, kind); }} className="grid min-h-24 gap-3 rounded-xl border-2 border-dashed border-slate-200 p-3 sm:grid-cols-2">
        {list(kind).length === 0 && <p className="col-span-full self-center text-center text-sm text-slate-400">גררו לכאן תמונות</p>}
        {list(kind).map(({ p, i }) => (
          <div key={p.id} className="flex gap-2 rounded-xl bg-slate-50 p-2" data-testid="photo-item">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.dataUrl} alt={p.label} className="h-16 w-20 rounded-lg object-cover" />
            <div className="min-w-0 flex-1"><Input aria-label="תיאור תמונה" value={p.label} onChange={(e) => patch({ photos: d.photos.map((x) => (x.id === p.id ? { ...x, label: e.target.value } : x)) })} className="h-8 text-xs" />
              <div className="mt-1 flex gap-1"><button aria-label="הזזה למעלה" className="rounded p-1 hover:bg-slate-200" onClick={() => patch({ photos: moveItem(d.photos, i, i - 1) })}><ChevronUp className="h-4 w-4" /></button><button aria-label="הזזה למטה" className="rounded p-1 hover:bg-slate-200" onClick={() => patch({ photos: moveItem(d.photos, i, i + 1) })}><ChevronDown className="h-4 w-4" /></button>
                <button aria-label="הסרת תמונה" className="ms-auto rounded p-1 text-danger hover:bg-danger-50" onClick={() => patch({ photos: d.photos.filter((x) => x.id !== p.id), analysis: null })}><Trash2 className="h-4 w-4" /></button></div></div>
          </div>))}
      </div>
    </Card>
  );

  return (
    <>
      <PageHeader title="פרויקט שיפוץ חדש" subtitle="הטיוטה נשמרת בדפדפן — אפשר להמשיך אחר כך." />
      {mode === "cloud" && !catalog.items && <Notice tone={catalog.error ? "danger" : "info"} className="mb-4">
        {catalog.error ? <>{catalog.error} <Button variant="secondary" onClick={catalog.retry}>ניסיון חוזר</Button></> : "טוען מחירון ארצי…"}
      </Notice>}
      <ol className="mb-6 flex gap-1 overflow-x-auto pb-2" aria-label="שלבי האשף">
        {STEPS.map((s, i) => (
          <li key={s} className="flex-1 min-w-[84px]"><button disabled={i > d.step && !canNext} onClick={() => i <= d.step && go(i)} aria-current={i === d.step ? "step" : undefined}
            className={cn("w-full rounded-xl px-2 py-2 text-xs font-semibold transition-colors", i === d.step ? "bg-brand text-on-brand" : i < d.step ? "bg-brand-50 text-brand-700" : "bg-surface text-slate-400")}>
            <span className="me-1">{i < d.step ? <Check className="inline h-3 w-3" /> : i + 1}</span>{s}</button></li>))}
      </ol>
      {error && <Notice tone="danger" className="mb-4">{error}</Notice>}

      {d.step === 0 && (
        <div className="space-y-4">
          <h2 className="text-lg font-bold">בחרו נכס</h2>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {state.properties.map((p) => (
              <button key={p.id} onClick={() => patch({ propertyId: p.id, roomIds: p.id === d.propertyId ? d.roomIds : [] })} aria-pressed={d.propertyId === p.id} data-testid="wizard-property"
                className={cn("rounded-2xl border-2 bg-surface p-5 text-start shadow-card transition", d.propertyId === p.id ? "border-brand" : "border-transparent hover:border-brand-100")}>
                <p className="font-bold">{p.name}</p><p className="text-sm text-slate-500">{p.city} · {p.totalAreaSqm} מ״ר</p></button>))}
          </div>
          <Link href="/properties" className="text-sm text-brand underline">יצירת נכס חדש</Link>
        </div>)}

      {d.step === 1 && property && (
        <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
          <Card><h2 className="mb-2 text-lg font-bold">בחרו חדרים לשיפוץ</h2><p className="mb-3 text-sm text-slate-500">לחיצה על חדר מוסיפה/מסירה אותו. אפשר לבחור כמה חדרים או את כל הנכס.</p>
            <FloorPlan rooms={property.rooms} plan={property.plan} selectedIds={d.roomIds} onSelect={(ids) => patch({ roomIds: ids })} multi backgroundUrl={property.plan.imageDataUrl} />
            <div className="mt-3 flex gap-2"><Button size="sm" variant="secondary" onClick={() => patch({ roomIds: property.rooms.map((r) => r.id) })}>כל הנכס</Button><Button size="sm" variant="ghost" onClick={() => patch({ roomIds: [] })}>ניקוי בחירה</Button></div></Card>
          <Card data-testid="wizard-measurements"><h3 className="mb-2 font-bold">מידות שנשלפו אוטומטית</h3>
            {rooms.length === 0 ? <p className="text-sm text-slate-400">לא נבחרו חדרים</p> : <TableWrap><table className="w-full"><thead><tr><Th>חדר</Th><Th>מידות</Th><Th>שטח</Th></tr></thead><tbody>{rooms.map((r) => (
              <tr key={r.id}><Td className="font-semibold">{r.name}</Td><Td><span className="num">{r.lengthM}×{r.widthM}</span> מ׳<br /><span className="text-xs text-slate-500">היקף {r.perimeterM} · תקרה {r.ceilingHeightM}</span></Td><Td>{formatNumber(r.areaSqm)} מ״ר{r.verification !== "verified" && <Badge tone="warning" className="mt-1">לא מאומת</Badge>}</Td></tr>))}</tbody></table></TableWrap>}
            <p className="mt-3 text-xs text-slate-500">אין צורך להזין מידות שוב — הן נלקחות מפרופיל הנכס ויישמרו כצילום מצב בפרויקט.</p></Card>
        </div>)}

      {d.step === 2 && (
        <Card><h2 className="mb-1 text-lg font-bold">היקף העבודה</h2><p className="mb-4 text-sm text-slate-500">אפשר לבחור כמה סוגי עבודות.</p>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3" role="group" aria-label="סוגי עבודה">
            {WORK_CATEGORIES.map((c) => (
              <label key={c} className={cn("flex cursor-pointer items-center gap-3 rounded-xl border-2 p-3 text-sm font-medium transition", d.scope.includes(c) ? "border-brand bg-brand-50" : "border-slate-100 bg-surface hover:border-brand-100")}>
                <input type="checkbox" className="h-4 w-4 accent-brand" checked={d.scope.includes(c)} onChange={() => patch({ scope: d.scope.includes(c) ? d.scope.filter((x) => x !== c) : [...d.scope, c] })} />{WORK_LABEL[c]}</label>))}
          </div>
          <div className="mt-4"><Field label="דרישות נוספות (טקסט חופשי)" htmlFor="notes"><Textarea id="notes" value={d.notes} onChange={(e) => patch({ notes: e.target.value })} placeholder="למשל: מקלחון זכוכית, ריצוף גדול פורמט…" /></Field></div></Card>)}

      {d.step === 3 && (<div className="grid gap-4 lg:grid-cols-2">{photoZone("current", "תמונות מצב קיים", "PNG/JPG/WebP עד 8MB. תמונות אלו ינותחו בשלב הבא.")}{photoZone("inspiration", "תמונות השראה", "לא נשלחות לניתוח מצב קיים.")}</div>)}

      {d.step === 4 && (
        <Card><h2 className="mb-1 text-lg font-bold">תיעוד מצב קיים</h2>
          <Notice tone="info" className="mb-4">סמנו מה שאתם רואים בחלל. זה מסייע לתמחור נכון ומציג מה כדאי להזמין בודק לפני שמתחילים. הסיכום נעשה על ידי כללים ולא על ידי AI, ואינו מאבחן ליקויים נסתרים (איטום, צנרת, חשמל, קונסטרוקציה).</Notice>
          <div className="grid gap-2 sm:grid-cols-2" role="group" aria-label="מצב קיים">{CONDITION_ITEMS.map((c) => (
            <label key={c.id} className={cn("flex cursor-pointer items-center gap-3 rounded-xl border-2 p-3 text-sm font-medium", (d.condition ?? []).includes(c.id) ? "border-brand bg-brand-50" : "border-slate-100 bg-white")}>
              <input type="checkbox" className="h-4 w-4 accent-brand" checked={(d.condition ?? []).includes(c.id)} onChange={() => toggleCondition(c.id)} />{c.label}</label>))}</div>
          {d.analysis && <Analysis a={d.analysis} />}
          <p className="mt-3 text-xs text-slate-500">אפשר לדלג על השלב.</p></Card>)}

      {d.step === 5 && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="space-y-4"><h2 className="text-lg font-bold">תקציב וגימור</h2>
            <Field label="תקציב רצוי (₪)" htmlFor="budget"><Input id="budget" type="number" min={1} value={d.budgetShekels || ""} onChange={(e) => patch({ budgetShekels: Number(e.target.value) })} /></Field>
            <fieldset><legend className="mb-2 text-sm font-medium">רמת גימור</legend><div className="grid grid-cols-3 gap-2">{FINISH_LEVELS.map((f) => (
              <label key={f} className={cn("cursor-pointer rounded-xl border-2 p-3 text-center text-sm font-semibold", d.finish === f ? "border-brand bg-brand-50" : "border-slate-100")}><input type="radio" name="finish" className="sr-only" checked={d.finish === f} onChange={() => patch({ finish: f })} />{FINISH_LABEL[f]}</label>))}</div></fieldset>
            <div className="grid grid-cols-2 gap-3"><Field label="תאריך התחלה מועדף" htmlFor="sd"><Input id="sd" type="date" value={d.startDate} onChange={(e) => patch({ startDate: e.target.value })} /></Field><Field label="תאריך סיום רצוי" htmlFor="ed"><Input id="ed" type="date" value={d.endDate} onChange={(e) => patch({ endDate: e.target.value })} /></Field></div></Card>
          <Card><h3 className="mb-2 font-bold">אומדן ראשוני (להמחשה)</h3>
            <p className="text-3xl font-extrabold">{formatILS(totals.minInclVat)} – {formatILS(totals.maxInclVat)}</p><p className="text-xs text-slate-500">כולל מע״מ · {catalog.items ? "מחירון ארצי לפריטים תואמים והערכות דמו ליתר הפריטים" : "מחירי דמו להמחשה בלבד"}</p>
            <p className={cn("mt-3 text-sm font-semibold", totals.midInclVat > budget ? "text-danger" : "text-success")}>{totals.midInclVat > budget ? `אמצע הטווח (${formatILS(totals.midInclVat)}) גבוה מהתקציב` : `אמצע הטווח (${formatILS(totals.midInclVat)}) בתוך התקציב`}</p></Card>
        </div>)}

      {d.step === 6 && property && (
        <Card data-testid="wizard-review" className="space-y-4"><h2 className="text-lg font-bold">סקירה ואישור</h2>
          <Field label="שם הפרויקט (אופציונלי)" htmlFor="pname"><Input id="pname" value={d.name} onChange={(e) => patch({ name: e.target.value })} placeholder={`שיפוץ ${rooms.map((r) => r.name).join(", ")}`} /></Field>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div><dt className="text-slate-500">נכס</dt><dd className="font-semibold">{property.name}</dd></div>
            <div><dt className="text-slate-500">חדרים</dt><dd className="font-semibold">{rooms.map((r) => `${r.name} (${r.areaSqm} מ״ר)`).join(", ")}</dd></div>
            <div><dt className="text-slate-500">עבודות</dt><dd className="font-semibold">{d.scope.map((s) => WORK_LABEL[s]).join(", ")}</dd></div>
            <div><dt className="text-slate-500">גימור</dt><dd className="font-semibold">{FINISH_LABEL[d.finish]}</dd></div>
            <div><dt className="text-slate-500">תקציב</dt><dd className="font-semibold">{formatILS(budget)}</dd></div>
            <div><dt className="text-slate-500">תמונות</dt><dd className="font-semibold">{d.photos.filter((p) => p.kind === "current").length} מצב קיים · {d.photos.filter((p) => p.kind === "inspiration").length} השראה</dd></div>
            <div><dt className="text-slate-500">אומדן (כולל מע״מ, להמחשה)</dt><dd className="font-semibold">{formatILS(totals.minInclVat)} – {formatILS(totals.maxInclVat)}</dd></div>
          </dl>
          {rooms.some((r) => r.verification !== "verified") && <Notice tone="warning">חלק מהחדרים טרם אומתו — הכמויות יסומנו כבעלות ביטחון נמוך ויידרש אישורכם.</Notice>}
          <Button size="lg" disabled={mode === "cloud" && !catalog.items} onClick={create} data-testid="create-project">אישור ויצירת כתב כמויות</Button></Card>)}

      {d.step > 0 && !property && <EmptyState title="לא נבחר נכס" action={<Button onClick={() => go(0)}>בחירת נכס</Button>} />}

      <div className="mt-6 flex justify-between">
        <Button variant="secondary" onClick={() => go(d.step - 1)} disabled={d.step === 0}><ArrowRight className="h-4 w-4" aria-hidden /> הקודם</Button>
        {d.step < STEPS.length - 1 && <Button onClick={() => go(d.step + 1)} disabled={!canNext} data-testid="wizard-next">הבא <ArrowLeft className="h-4 w-4" aria-hidden /></Button>}
      </div>
    </>
  );
}

export default function NewProjectPage() { return <Suspense fallback={<Spinner />}><Wizard /></Suspense>; }
