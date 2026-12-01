"use client";
import Link from "next/link";
import { use, useEffect, useState } from "react";
import { RoleGate } from "@/components/role-gate";
import { useStore } from "@/components/store";
import { Badge, Button, Card, CardTitle, Field, Input, Notice, PageHeader, Select, Spinner, TableWrap, Td, Textarea, Th } from "@/components/ui";
import { getSupabase } from "@/lib/supabase/client";
import { getRequest, listMyQuotes, photoUrls, saveContractorQuote, type OpenRequest } from "@/lib/marketplace";
import { FINISH_LABEL, WORK_LABEL, type FinishLevel, type Quote, type WorkCategory } from "@/lib/schemas";
import { formatILS, ils, sum } from "@/lib/money";

function Builder({ id }: { id: string }) {
  const { userId } = useStore();
  const sb = getSupabase();
  const [req, setReq] = useState<OpenRequest | null | undefined>(undefined);
  const [photos, setPhotos] = useState<string[]>([]);
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [specs, setSpecs] = useState<Record<string, string>>({});
  const [f, setF] = useState({ vat: "unspecified" as Quote["vat"], warranty: "", days: "", terms: "", excl: "", valid: "", notes: "" });
  const [existing, setExisting] = useState<{ id: string; status: string } | null>(null);
  const [msg, setMsg] = useState<{ tone: "success" | "danger"; text: string } | null>(null);

  useEffect(() => {
    if (!sb || !userId) return;
    (async () => {
      try {
        const r = await getRequest(sb, id); setReq(r);
        if (!r) return;
        setPhotos(await photoUrls(sb, r.payload.photoPaths));
        const mine = (await listMyQuotes(sb, userId)).find((q) => q.request_id === id);
        if (mine) {
          setExisting({ id: mine.id, status: mine.status });
          const pr: Record<string, string> = {}, sp: Record<string, string> = {};
          for (const it of mine.quote.items) { if (it.boqKey) { pr[it.boqKey] = String(it.totalAgorot / 100); if (it.spec) sp[it.boqKey] = it.spec; } }
          setPrices(pr); setSpecs(sp);
          setF({ vat: mine.quote.vat, warranty: mine.quote.warrantyMonths?.toString() ?? "", days: mine.quote.durationDays?.toString() ?? "", terms: mine.quote.paymentTerms, excl: mine.quote.exclusions.join(", "), valid: mine.quote.validUntil ?? "", notes: mine.quote.notes });
        }
      } catch (e) { setMsg({ tone: "danger", text: (e as Error).message }); setReq(null); }
    })();
  }, [sb, userId, id]);

  if (req === undefined) return <Spinner />;
  if (!req) return <Notice tone="warning">הבקשה לא נמצאה, נסגרה, או שאינה מתאימה לפרופיל שלך.</Notice>;
  const total = sum(Object.values(prices).map((v) => (Number(v) > 0 ? ils(Number(v)) : 0)));
  const locked = existing?.status === "submitted";

  async function save(status: "draft" | "submitted") {
    try {
      const items = req!.payload.boq.filter((b) => Number(prices[b.key]) > 0).map((b, n) => ({ id: `n${n}`, boqKey: b.key, description: b.description, totalAgorot: ils(Number(prices[b.key])), spec: specs[b.key]?.trim() || undefined }));
      if (!items.length) throw new Error("יש להזין מחיר לפחות לפריט אחד");
      const warranty = f.warranty ? Number(f.warranty) : null, days = f.days ? Number(f.days) : null;
      if (status === "submitted") {
        if (f.vat === "unspecified") throw new Error('יש לציין אם המחירים כוללים מע"מ');
        if (warranty === null || !(warranty >= 0)) throw new Error("יש לציין תקופת אחריות (בחודשים)");
        if (!days || days < 1) throw new Error("יש לציין משך עבודה משוער בימים");
        if (f.terms.trim().length < 3) throw new Error("יש לציין תנאי תשלום");
        if (!f.valid) throw new Error("יש לציין תוקף להצעה");
        const missing = req!.payload.boq.filter((b) => !(Number(prices[b.key]) > 0));
        if (missing.length && !f.excl.trim() && !confirm(`לא תומחרו ${missing.length} פריטים (${missing.map((m) => m.category).join(", ")}). פריט חסר אינו נחשב כעלות אפס אצל בעל הנכס. לשלוח בכל זאת? מומלץ לציין החרגות.`)) return;
      }
      const q: Quote = { id: existing?.id ?? "", contractorName: "", source: "marketplace", verifiedContractor: false, items, vat: f.vat, warrantyMonths: warranty, paymentTerms: f.terms.trim(), durationDays: days, exclusions: f.excl.split(",").map((x) => x.trim()).filter(Boolean), validUntil: f.valid || null, notes: f.notes };
      const qid = await saveContractorQuote(sb!, userId!, req!, q, status, existing?.id ?? null);
      setExisting({ id: qid, status });
      setMsg({ tone: "success", text: status === "draft" ? "הטיוטה נשמרה" : "ההצעה נשלחה לבעל הנכס" });
    } catch (e) { setMsg({ tone: "danger", text: (e as Error).message }); }
  }

  const p = req.payload;
  return (
    <>
      <PageHeader title={`בקשה: ${p.area}`} subtitle="זה כל המידע שבעל הנכס אישר לשתף. כתובת מדויקת ותכנית מלאה אינן משותפות." actions={<Link href={`/messages?project=${req.project_id}&contractor=${userId}`}><Button variant="secondary">שאלה לבעל הנכס</Button></Link>} />
      {msg && <Notice tone={msg.tone} className="mb-4">{msg.text}</Notice>}
      <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        <div className="space-y-4">
          <Card><CardTitle>חדרים (מידות מנורמלות לפי פרופיל הנכס)</CardTitle>{p.rooms.map((r) => <div key={r.name} className="border-b border-slate-100 py-2 text-sm"><b>{r.name}</b> · {r.areaSqm} מ״ר · {r.lengthM}×{r.widthM} מ׳<br /><span className="text-xs text-slate-500">היקף {r.perimeterM} מ׳ · תקרה {r.ceilingHeightM} מ׳ · קירות נטו {r.netWallSqm} מ״ר · {r.openings} פתחים</span></div>)}</Card>
          <Card><CardTitle>היקף</CardTitle><div className="flex flex-wrap gap-1">{p.categories.map((c) => <Badge key={c} tone="brand">{WORK_LABEL[c as WorkCategory] ?? c}</Badge>)}<Badge>{FINISH_LABEL[p.finish as FinishLevel] ?? p.finish}</Badge></div>
            {(p.timeline.start || p.timeline.end) && <p className="mt-2 text-sm">לו״ז מועדף: {p.timeline.start || "—"} עד {p.timeline.end || "—"}</p>}{p.notes && <p className="mt-2 text-sm">הערות: {p.notes}</p>}</Card>
          {photos.length > 0 && <Card><CardTitle>תמונות שאושרו לשיתוף</CardTitle><div className="grid grid-cols-2 gap-2">{photos.map((u) => /* eslint-disable-next-line @next/next/no-img-element */ <img key={u} src={u} alt="תמונת מצב קיים" className="aspect-[4/3] w-full rounded-lg object-cover" />)}</div></Card>}
        </div>
        <Card>
          <CardTitle>הצעת מחיר מפורטת</CardTitle>
          {locked && <Notice tone="success" className="mb-3">ההצעה נשלחה ואינה ניתנת לעריכה.</Notice>}
          <TableWrap><table className="w-full"><thead><tr><Th>פריט</Th><Th>כמות</Th><Th>מחיר ₪</Th><Th>מפרט</Th></tr></thead><tbody>{p.boq.map((b) => (
            <tr key={b.key}><Td><b>{b.category}</b><p className="text-xs text-slate-500">{b.description}</p>{b.confidence === "low" && <Badge tone="warning">כמות משוערת</Badge>}</Td><Td className="whitespace-nowrap">{b.quantity} {b.unit}</Td>
              <Td><Input type="number" min={0} className="h-8 w-28" aria-label={`מחיר ${b.category}`} disabled={locked} value={prices[b.key] ?? ""} onChange={(e) => setPrices({ ...prices, [b.key]: e.target.value })} /></Td>
              <Td><Input className="h-8" aria-label={`מפרט ${b.category}`} disabled={locked} value={specs[b.key] ?? ""} onChange={(e) => setSpecs({ ...specs, [b.key]: e.target.value })} /></Td></tr>))}</tbody></table></TableWrap>
          <p className="mt-2 font-bold">סה״כ: <span className="num" data-testid="quote-total">{formatILS(total)}</span></p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Field label="מע״מ" htmlFor="q-vat"><Select id="q-vat" disabled={locked} value={f.vat} onChange={(e) => setF({ ...f, vat: e.target.value as Quote["vat"] })}><option value="unspecified">יש לבחור…</option><option value="included">המחירים כוללים מע״מ</option><option value="excluded">המחירים אינם כוללים מע״מ</option></Select></Field>
            <Field label="אחריות (חודשים)" htmlFor="q-w"><Input id="q-w" type="number" min={0} disabled={locked} value={f.warranty} onChange={(e) => setF({ ...f, warranty: e.target.value })} /></Field>
            <Field label="משך עבודה (ימים)" htmlFor="q-d"><Input id="q-d" type="number" min={1} disabled={locked} value={f.days} onChange={(e) => setF({ ...f, days: e.target.value })} /></Field>
            <Field label="תוקף ההצעה" htmlFor="q-v"><Input id="q-v" type="date" disabled={locked} value={f.valid} onChange={(e) => setF({ ...f, valid: e.target.value })} /></Field>
            <div className="sm:col-span-2"><Field label="תנאי תשלום" htmlFor="q-t"><Input id="q-t" disabled={locked} value={f.terms} onChange={(e) => setF({ ...f, terms: e.target.value })} placeholder="למשל: 30% מקדמה, 40% באמצע, 30% בסיום" /></Field></div>
            <div className="sm:col-span-2"><Field label="החרגות (מופרדות בפסיק)" htmlFor="q-e"><Input id="q-e" disabled={locked} value={f.excl} onChange={(e) => setF({ ...f, excl: e.target.value })} /></Field></div>
            <div className="sm:col-span-2"><Field label="הערות" htmlFor="q-n"><Textarea id="q-n" disabled={locked} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field></div>
          </div>
          {!locked && <div className="mt-4 flex gap-2"><Button variant="secondary" onClick={() => save("draft")}>שמירת טיוטה</Button><Button onClick={() => save("submitted")} data-testid="submit-quote">שליחת הצעה</Button></div>}
        </Card>
      </div>
    </>
  );
}
export default function Page({ params }: { params: Promise<{ id: string }> }) { const { id } = use(params); return <RoleGate need="contractor"><Builder id={id} /></RoleGate>; }
