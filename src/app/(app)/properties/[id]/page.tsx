"use client";
import { renovationHistory } from "@/lib/lifecycle";
import { readPlanLabels } from "@/lib/extract/plan-text";
import { labelCandidates } from "@/lib/extract/room-labels";
import Link from "next/link";
import { use, useState } from "react";
import { Box, FileUp, ListChecks, Map, Plus, ScanLine, Trash2 } from "lucide-react";
import { useStore } from "@/components/store";
import { FloorPlan } from "@/components/floor-plan";
import dynamic from "next/dynamic";
import { RoomPanel } from "@/components/room-panel";
import { PropertyFormView } from "@/components/property-form";
import { Badge, Button, Card, EmptyState, Field, Input, Notice, PageHeader, TableWrap, Td, Th } from "@/components/ui";
import { cn } from "@/lib/cn";
import { PLAN_TYPES, MAX_PLAN_BYTES, imageToDataUrl, validateUpload } from "@/lib/files";
import { fromMeters } from "@/lib/geometry";
import { getAIProvider } from "@/lib/ai/provider";
import { getSupabase } from "@/lib/supabase/client";
import { PLAN_BUCKET } from "@/lib/repository/cloud";
import { ROOM_TYPE_LABEL } from "@/lib/schemas";

const House3D = dynamic(() => import("@/components/house-3d").then((m) => m.House3D), { ssr: false, loading: () => <p className="p-6 text-sm text-slate-500">טוען תצוגת 3D…</p> });

type Tab = "plan" | "3d" | "list" | "original";

export default function PropertyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { state, run, mode, userId } = useStore();
  const property = state.properties.find((p) => p.id === id);
  const [tab, setTab] = useState<Tab>("plan");
  const [sel, setSel] = useState<string[]>([]);
  const [editShape, setEditShape] = useState(false);
  const [editInfo, setEditInfo] = useState(false);
  const [msg, setMsg] = useState<{ tone: "success" | "danger" | "warning"; text: string } | null>(null);
  const [calib, setCalib] = useState<{ w: string; h: string } | null>(null);
  const [detecting, setDetecting] = useState(false);

  if (!property) return <EmptyState title="הנכס לא נמצא" action={<Link href="/properties" className="text-brand underline">חזרה לנכסים</Link>} />;
  const room = property.rooms.find((r) => r.id === sel[0]);
  const history = renovationHistory(property, state.projects);
  const guard = (fn: () => void, ok?: string) => { try { fn(); setMsg(ok ? { tone: "success", text: ok } : null); } catch (e) { setMsg({ tone: "danger", text: (e as Error).message }); } };

  async function detectRooms() {
    const pl = property!.plan;
    setDetecting(true);
    try {
      if (!pl.imageDataUrl) throw new Error("זיהוי אוטומטי זמין רק לתכנית שהועלתה כתמונה (PNG/JPG).");
      if (!pl.calibrated) throw new Error("יש קודם לכייל את רוחב התכנית במטרים (שמירת כיול) — המערכת לא מנחשת מידות.");
      const blob = await (await fetch(pl.imageDataUrl)).blob();
      const a = await getAIProvider().analyzeFloorPlan({ file: blob, fileName: pl.fileName ?? "plan", widthM: pl.widthM });
      if (!a.candidates.length) { setMsg({ tone: "warning", text: "לא זוהו חדרים בתכנית. נסו תמונה חדה יותר עם קווי קירות כהים, או סרטטו ידנית." }); return; }
      if (Math.abs(a.heightM - pl.heightM) / pl.heightM > 0.03) run((r) => r.setPlan(id, { ...pl, heightM: a.heightM }));
      // Optional, best-effort: read Hebrew/English labels (kitchen, מטבח, garage…) and name rooms by the text inside them.
      let cands = a.candidates, named = 0, ocrNote = "";
      try {
        const t = await readPlanLabels(blob, (m) => setMsg({ tone: "warning", text: m }));
        const l = labelCandidates(cands, t.phrases); cands = l.candidates; named = l.named;
        ocrNote = ` (נקראו ${t.wordCount} מילים מהתכנית${named ? "" : "; אף אחת לא זוהתה כשם חדר מוכר בתוך חדר"})`;
      } catch (e) { ocrNote = ` (קריאת הטקסט מהתכנית נכשלה: ${(e as Error).message})`; }
      const added = cands.map((c) => run((r) => r.addRoom(id, { name: c.name, type: c.type, polygon: c.polygon, ceilingHeightM: property!.defaultCeilingHeightM, verification: "ai_candidate" })));
      setSel(added.slice(0, 1).map((r) => r.id));
      setMsg({ tone: "warning", text: `זוהו ${a.candidates.length} חללים מועמדים${named ? `, ${named} קיבלו שם מהטקסט בתכנית (יש לוודא)` : ""}${ocrNote}${a.candidates.some((c) => c.type === "hallway") ? ` (כולל ${a.candidates.filter((c) => c.type === "hallway").length} חלל מעבר)` : ""}${a.skipped ? ` (${a.skipped} צורות נדחו)` : ""}. ${a.disclaimer}` });
    } catch (e) { setMsg({ tone: "danger", text: (e as Error).message }); }
    finally { setDetecting(false); }
  }

  async function deletePlan() {
    const pl = property!.plan;
    const n = property!.rooms.length;
    if (!window.confirm(`למחוק את התכנית${n ? ` ואת ${n} החדרים שהוגדרו עליה` : ""}? הנכס עצמו נשאר. פרויקטים קיימים לא יושפעו, כי נשמר בהם צילום מידות.`)) return;
    try {
      const sb = getSupabase();
      if (mode === "cloud" && sb && pl.storagePath) {
        const { error } = await sb.storage.from(PLAN_BUCKET).remove([pl.storagePath]);
        if (error) throw new Error(`מחיקת הקובץ מהאחסון נכשלה: ${error.message}`);
      }
      run((r) => { for (const room of property!.rooms) r.deleteRoom(id, room.id); r.setPlan(id, { widthM: 12.5, heightM: 10, source: "none", calibrated: false }); });
      setSel([]); setCalib(null);
      setMsg({ tone: "success", text: "התכנית נמחקה. אפשר להעלות תכנית חדשה." });
    } catch (e) { setMsg({ tone: "danger", text: (e as Error).message }); }
  }

  async function onPlanFile(f: File | undefined) {
    if (!f) return;
    const v = validateUpload(f, PLAN_TYPES, MAX_PLAN_BYTES);
    if (!v.ok) { setMsg({ tone: "danger", text: v.error }); return; }
    try {
      const imageDataUrl = f.type === "application/pdf" ? undefined : await imageToDataUrl(f, 1600);
      let storagePath: string | undefined;
      const sb = getSupabase();
      if (mode === "cloud" && sb && userId) {
        const ext = f.type === "application/pdf" ? "pdf" : f.type === "image/png" ? "png" : "jpg";
        const path = `${userId}/${id}/plan-${crypto.randomUUID()}.${ext}`;
        const { error } = await sb.storage.from(PLAN_BUCKET).upload(path, f, { contentType: f.type });
        if (error) throw new Error(`העלאת התכנית נכשלה: ${error.message}`);
        if (property!.plan.storagePath) await sb.storage.from(PLAN_BUCKET).remove([property!.plan.storagePath]);
        storagePath = path;
      }
      run((r) => r.setPlan(id, { ...property!.plan, source: "upload", fileName: f.name, calibrated: false, imageDataUrl, storagePath, mimeType: f.type }));
      setCalib({ w: String(property!.plan.widthM), h: String(property!.plan.heightM) });
      setMsg({ tone: "warning", text: "התכנית נשמרה. כדי שהמידות יהיו נכונות יש לכייל אותה לפי מידה ידועה, ואז לצייר/לערוך חדרים ולאמת אותם." });
    } catch (e) { setMsg({ tone: "danger", text: (e as Error).message }); }
  }

  return (
    <>
      <PageHeader title={property.name} subtitle={`${property.address}, ${property.city} · ${property.totalAreaSqm} מ״ר · קומה ${property.floor}`}
        actions={<><Button variant="secondary" onClick={() => setEditInfo((v) => !v)}>עריכת פרטי נכס</Button><Link href={`/projects/new?property=${id}`}><Button>שיפוץ חדש</Button></Link></>} />
      {msg && <Notice tone={msg.tone} className="mb-4">{msg.text}</Notice>}
      {editInfo && <Card className="mb-6"><PropertyFormView defaults={property} submitLabel="שמירת שינויים" onSubmit={(v) => guard(() => { run((r) => r.updateProperty(id, v)); setEditInfo(false); }, "הפרטים נשמרו")} /></Card>}

      <div role="tablist" aria-label="תצוגות נכס" className="mb-4 flex gap-1 rounded-xl bg-surface p-1 shadow-card w-fit">
        {([["plan", "תכנית אינטראקטיבית", Map], ["3d", "תצוגת 3D", Box], ["list", "רשימת חדרים", ListChecks], ["original", "תכנית מקורית", ScanLine]] as const).map(([t, l, Icon]) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={cn("flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold", tab === t ? "bg-brand text-on-brand" : "text-slate-600 hover:bg-slate-50")}><Icon className="h-4 w-4" aria-hidden />{l}</button>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          {tab === "plan" && (
            <Card>
              {property.rooms.length ? (
                <FloorPlan rooms={property.rooms} plan={property.plan} selectedIds={sel} onSelect={setSel} multi={false} editable={editShape} backgroundUrl={property.plan.imageDataUrl}
                  onPolygonChange={(rid, poly) => guard(() => run((r) => r.updateRoom(id, rid, { polygon: poly })), "הצורה עודכנה — יש לאמת את המידות מחדש")} />
              ) : <EmptyState title="אין חדרים עדיין" text="העלו תכנית והוסיפו חדרים ידנית, ואז ערכו את הצורה." />}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button size="sm" variant={editShape ? "primary" : "secondary"} aria-pressed={editShape} onClick={() => setEditShape((v) => !v)}>{editShape ? "סיום עריכת צורה" : "עריכת צורת חדר"}</Button>
                <Button size="sm" variant="secondary" onClick={() => guard(() => { const poly = fromMeters([{ x: property.plan.widthM / 2 - 1.5, y: property.plan.heightM / 2 - 1.5 }, { x: property.plan.widthM / 2 + 1.5, y: property.plan.heightM / 2 - 1.5 }, { x: property.plan.widthM / 2 + 1.5, y: property.plan.heightM / 2 + 1.5 }, { x: property.plan.widthM / 2 - 1.5, y: property.plan.heightM / 2 + 1.5 }], property.plan.widthM, property.plan.heightM); const n = run((r) => r.addRoom(id, { name: `חדר ${property.rooms.length + 1}`, type: "other", polygon: poly, ceilingHeightM: property.defaultCeilingHeightM })); setSel([n.id]); }, "חדר נוסף — גררו את הנקודות להתאמה לתכנית")}><Plus className="h-4 w-4" aria-hidden /> הוספת חדר</Button>
                <span className="text-xs text-slate-500">צורות נשמרות כקואורדינטות מנורמלות. שינוי צורה מסמן את החדר כ״טרם אומת״.</span>
              </div>
            </Card>
          )}
          {tab === "3d" && (property.rooms.length ? <House3D rooms={property.rooms} plan={property.plan} selectedIds={sel} onSelect={setSel} /> : <EmptyState title="אין חדרים להצגה בתלת־ממד" />)}
          {tab === "list" && (
            <Card><TableWrap><table className="w-full" data-testid="rooms-table"><thead><tr><Th>חדר</Th><Th>סוג</Th><Th>שטח</Th><Th>היקף</Th><Th>תקרה</Th><Th>סטטוס</Th><Th><span className="sr-only">פעולות</span></Th></tr></thead>
              <tbody>{property.rooms.map((r) => (
                <tr key={r.id}><Td className="font-semibold">{r.name}</Td><Td>{ROOM_TYPE_LABEL[r.type]}</Td><Td>{r.areaSqm} מ״ר</Td><Td>{r.perimeterM} מ׳</Td><Td>{r.ceilingHeightM} מ׳</Td>
                  <Td>{r.verification === "verified" ? <Badge tone="success">מאומת</Badge> : <Badge tone="warning">טרם אומת</Badge>}</Td>
                  <Td className="whitespace-nowrap"><Link className="text-brand hover:underline" href={`/properties/${id}/rooms/${r.id}`}>פרטים</Link>
                    <button className="ms-3 text-danger" aria-label={`מחיקת ${r.name}`} onClick={() => { if (confirm(`למחוק את ${r.name}?`)) run((x) => x.deleteRoom(id, r.id)); }}><Trash2 className="inline h-4 w-4" /></button></Td></tr>))}</tbody></table></TableWrap>
              {property.rooms.some((r) => r.verification !== "verified") && <div className="mt-3"><Button size="sm" variant="soft" onClick={() => { if (confirm("לאשר את המידות של כל החדרים כמאומתות? ודאו שבדקתם אותן מול התכנית.")) guard(() => run((x) => { for (const r of property.rooms) if (r.verification !== "verified") x.updateRoom(id, r.id, { verify: true }); }), "כל החדרים סומנו כמאומתים")}}>אישור כל החדרים כמאומתים</Button></div>}
              <p className="mt-2 text-xs text-slate-500">סה״כ שטח חדרים: {property.rooms.reduce((s, r) => s + r.areaSqm, 0).toFixed(1)} מ״ר (כולל מרפסת אם הוגדרה)</p></Card>
          )}
          {tab === "original" && (
            <Card>
              {property.plan.imageDataUrl ? <img src={property.plan.imageDataUrl} alt="התכנית המקורית שהועלתה" className="w-full rounded-xl" /> :
                property.plan.source === "demo" ? <Notice tone="info" title="תכנית סכמטית (דמו)">הנכס לדוגמה משתמש בתכנית סכמטית שנוצרה במערכת — אין קובץ מקורי. העלו תכנית משלכם בנכס חדש.</Notice> :
                property.plan.fileName ? <Notice tone="info">הקובץ <b>{property.plan.fileName}</b> נשמר. תצוגה מקדימה של PDF אינה זמינה כרגע.</Notice> : <EmptyState title="לא הועלתה תכנית" />}
            </Card>
          )}
          <Card>
            <h3 className="mb-2 flex items-center gap-2 font-bold"><FileUp className="h-4 w-4" aria-hidden /> תכנית אדריכלית</h3>
            <p className="mb-3 text-sm text-slate-600">PDF, PNG או JPG (עד 10MB). בהתחברות הקובץ נשמר בענן באחסון פרטי (גישה רק לבעלים); במצב הדגמה הוא נשמר בדפדפן בלבד. <b>זיהוי חדרים אוטומטי</b> (ראייה ממוחשבת, תמונות PNG/JPG בלבד, אחרי כיול מידה) מחזיר מועמדים בלבד — יש לבדוק ולאמת כל חדר. אפשר גם לצייר חדרים ידנית.</p>
            <input type="file" accept=".pdf,.png,.jpg,.jpeg" aria-label="העלאת תכנית" onChange={(e) => onPlanFile(e.target.files?.[0])} className="text-sm" />
            {property.plan.source === "upload" && <div className="mt-3"><Button variant="danger" onClick={deletePlan}>מחיקת התכנית</Button></div>}
            {property.plan.source === "upload" && property.plan.imageDataUrl && <div className="mt-3"><Button variant="secondary" disabled={detecting} onClick={detectRooms}>{detecting ? "מזהה חדרים…" : "זיהוי חדרים אוטומטי (מועמדים)"}</Button></div>}
            {(calib || !property.plan.calibrated) && property.plan.source !== "demo" && (
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <Field label="רוחב התכנית במטרים (מידה ידועה)"><Input type="number" step="0.1" value={calib?.w ?? String(property.plan.widthM)} onChange={(e) => setCalib({ w: e.target.value, h: calib?.h ?? String(property.plan.heightM) })} /></Field>
                <Field label="גובה התכנית במטרים"><Input type="number" step="0.1" value={calib?.h ?? String(property.plan.heightM)} onChange={(e) => setCalib({ h: e.target.value, w: calib?.w ?? String(property.plan.widthM) })} /></Field>
                <div className="flex items-end"><Button onClick={() => guard(() => { run((r) => r.setPlan(id, { ...property.plan, widthM: Number(calib?.w ?? property.plan.widthM), heightM: Number(calib?.h ?? property.plan.heightM), calibrated: true })); setCalib(null); }, "הכיול נשמר. המידות חושבו מחדש ויש לאמתן.")}>שמירת כיול</Button></div>
              </div>)}
            {!property.plan.calibrated && property.plan.source === "upload" && <p className="mt-2 text-xs font-medium text-warning">ללא מידה ידועה לא ניתן לדעת את הגודל האמיתי — המערכת לא ממציאה מידות.</p>}
          </Card>
        </div>
        <div className="space-y-4">
          {tab !== "original" && (room ? <RoomPanel room={room} property={property} /> : <Card className="text-sm text-slate-500">בחרו חדר בתכנית או ברשימה כדי לראות מידות, פתחים והיסטוריה.</Card>)}
          {tab === "list" && !room && property.rooms.length > 0 && <div className="flex flex-wrap gap-1">{property.rooms.map((r) => <Button key={r.id} size="sm" variant="secondary" onClick={() => setSel([r.id])}>{r.name}</Button>)}</div>}
          <Card><h3 className="mb-2 font-bold">היסטוריית שיפוצים</h3>{history.length ? <ul className="space-y-2 text-sm">{history.map((h) => <li key={h.date + h.title}><b>{h.title}</b> <span className="text-slate-500">({h.date})</span><br /><span className="text-slate-500">{h.description}</span></li>)}</ul> : <p className="text-sm text-slate-400">אין עדיין</p>}</Card>
        </div>
      </div>
    </>
  );
}
