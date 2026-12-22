"use client";
import { useCallback, useEffect, useState } from "react";
import { Badge, Button, Card, CardTitle, Field, Input, Notice, Select } from "./ui";
import { getSupabase } from "@/lib/supabase/client";
import { addDocument, addPortfolioPhoto, deleteDocument, deletePortfolioPhoto, DOC_KIND_LABEL, listDocuments, listPortfolio, listReviews, type ContractorDoc, type PortfolioItem, type Review } from "@/lib/lifecycle-data";
import { ratingSummary } from "@/lib/lifecycle";

export function Stars({ value }: { value: number }) { return <span aria-label={`${value} מתוך 5`} className="text-warning">{"★".repeat(Math.round(value))}{"☆".repeat(5 - Math.round(value))}</span>; }

/** Read-only: shown to anyone signed in on a contractor's public page. */
export function PortfolioGallery({ contractorId }: { contractorId: string }) {
  const sb = getSupabase();
  const [items, setItems] = useState<PortfolioItem[] | null>(null);
  useEffect(() => { if (sb) listPortfolio(sb, contractorId).then(setItems).catch(() => setItems([])); }, [sb, contractorId]);
  if (!items?.length) return null;
  return <Card><CardTitle>תיק עבודות</CardTitle><div className="grid gap-3 sm:grid-cols-3">{items.map((i) => <figure key={i.id}><a href={i.url} target="_blank" rel="noopener noreferrer"><img src={i.url} alt={i.caption ?? "עבודה קודמת"} className="h-40 w-full rounded-xl object-cover" /></a>{i.caption && <figcaption className="mt-1 text-xs text-slate-600">{i.caption}</figcaption>}</figure>)}</div></Card>;
}

export function ReviewList({ contractorId }: { contractorId: string }) {
  const sb = getSupabase();
  const [items, setItems] = useState<Review[] | null>(null);
  useEffect(() => { if (sb) listReviews(sb, contractorId).then(setItems).catch(() => setItems([])); }, [sb, contractorId]);
  if (!items) return null;
  const s = ratingSummary(items);
  return (
    <Card><CardTitle>ביקורות מאומתות</CardTitle>
      {s.average === null ? <p className="text-sm text-slate-500">עדיין אין ביקורות. ביקורת יכולה להיכתב רק על ידי בעל פרויקט שהושלם דרך המערכת.</p> : <>
        <p className="mb-3 text-sm"><Stars value={s.average} /> <b>{s.average}</b> · {s.count} ביקורות</p>
        <ul className="space-y-3">{items.map((r) => <li key={r.id} className="border-b border-slate-100 pb-2 text-sm"><Stars value={r.rating} /> <span className="text-xs text-slate-500">{r.created_at.slice(0, 10)}</span>{r.body && <p className="mt-1">{r.body}</p>}</li>)}</ul></>}
    </Card>
  );
}

/** Contractor's own management of portfolio photos (max 12) and optional private documents (max 10). */
export function PortfolioManager({ uid }: { uid: string }) {
  const sb = getSupabase();
  const [items, setItems] = useState<PortfolioItem[]>([]);
  const [caption, setCaption] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => { if (sb) try { setItems(await listPortfolio(sb, uid)); } catch (e) { setErr((e as Error).message); } }, [sb, uid]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);
  return (
    <Card className="max-w-2xl"><CardTitle>תיק עבודות</CardTitle>
      <p className="mb-3 text-sm text-slate-600">תמונות של עבודות קודמות, יוצגו לבעלי נכסים בפרופיל שלכם (עד 12). העלו רק תמונות שאתם רשאים לפרסם, בלי פרטי לקוח או כתובות.</p>
      {err && <Notice tone="danger" className="mb-2">{err}</Notice>}
      <div className="mb-3 flex flex-wrap items-end gap-2">
        <Field label="כיתוב (אופציונלי)" htmlFor="pf-cap"><Input id="pf-cap" maxLength={200} value={caption} onChange={(e) => setCaption(e.target.value)} /></Field>
        <label className="inline-flex h-10 cursor-pointer items-center rounded-xl border border-slate-200 px-4 text-sm font-semibold hover:bg-slate-50">{busy ? "מעלה…" : "הוספת תמונה"}
          <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={busy || items.length >= 12} onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f || !sb) return; setBusy(true); setErr(null); try { await addPortfolioPhoto(sb, uid, f, caption); setCaption(""); await load(); } catch (x) { setErr((x as Error).message); } finally { setBusy(false); } }} /></label>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">{items.map((i) => <figure key={i.id}><img src={i.url} alt={i.caption ?? "עבודה קודמת"} className="h-28 w-full rounded-xl object-cover" /><figcaption className="mt-1 flex items-center justify-between gap-1 text-xs"><span className="truncate">{i.caption}</span><button className="text-red-500 hover:underline" onClick={async () => { try { await deletePortfolioPhoto(sb!, i); await load(); } catch (x) { setErr((x as Error).message); } }}>מחיקה</button></figcaption></figure>)}</div>
    </Card>
  );
}

export function DocumentsManager({ uid }: { uid: string }) {
  const sb = getSupabase();
  const [docs, setDocs] = useState<ContractorDoc[]>([]);
  const [kind, setKind] = useState("license");
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => { if (sb) try { setDocs(await listDocuments(sb, uid)); } catch (e) { setErr((e as Error).message); } }, [sb, uid]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);
  return (
    <Card className="max-w-2xl"><CardTitle>מסמכים (אופציונלי, פרטי)</CardTitle>
      <p className="mb-3 text-sm text-slate-600">רישיון, ביטוח או תעודת הסמכה. המסמכים נראים רק לכם ולמנהל המערכת לצורך אימות, ולא לבעלי נכסים. העלאה אינה מעניקה אימות אוטומטי.</p>
      {err && <Notice tone="danger" className="mb-2">{err}</Notice>}
      <div className="mb-3 grid items-end gap-2 sm:grid-cols-[140px_1fr_auto]">
        <Field label="סוג" htmlFor="doc-k"><Select id="doc-k" value={kind} onChange={(e) => setKind(e.target.value)}>{Object.entries(DOC_KIND_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
        <Field label="שם המסמך" htmlFor="doc-t"><Input id="doc-t" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <label className="inline-flex h-10 cursor-pointer items-center rounded-xl border border-slate-200 px-4 text-sm font-semibold hover:bg-slate-50">{busy ? "מעלה…" : "העלאת קובץ"}
          <input type="file" accept="application/pdf,image/png,image/jpeg" className="sr-only" disabled={busy} onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f || !sb) return; setBusy(true); setErr(null); try { await addDocument(sb, uid, f, kind, title); setTitle(""); await load(); } catch (x) { setErr((x as Error).message); } finally { setBusy(false); } }} /></label>
      </div>
      <ul className="space-y-1 text-sm">{docs.map((d) => <li key={d.id} className="flex items-center gap-2"><Badge>{DOC_KIND_LABEL[d.kind] ?? d.kind}</Badge><a className="flex-1 text-brand underline" href={d.url} target="_blank" rel="noopener noreferrer">{d.title}</a><button className="text-red-500 hover:underline" onClick={async () => { try { await deleteDocument(sb!, d); await load(); } catch (x) { setErr((x as Error).message); } }}>מחיקה</button></li>)}{!docs.length && <li className="text-slate-400">אין מסמכים</li>}</ul>
    </Card>
  );
}
