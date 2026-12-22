"use client";
import { use, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Check, ClipboardPaste, Lightbulb, Send, ShieldAlert } from "lucide-react";
import { useStore } from "@/components/store";
import { useProject } from "@/lib/hooks/use-project";
import { CompareChart } from "@/components/charts";
import { Badge, Button, Card, CardTitle, Field, Input, Notice, TableWrap, Td, Textarea, Th } from "@/components/ui";
import { cn } from "@/lib/cn";
import { buildQuoteRequestShare, buildRequestPayload } from "@/lib/authz";
import { getSupabase } from "@/lib/supabase/client";
import { closeRequest, getProjectRequest, publishRequest } from "@/lib/marketplace";
import { demoQuotesForBoq } from "@/lib/demo-data";
import { parseQuoteDocument } from "@/lib/extract/quote-parser";
import { quoteFromParsed } from "@/lib/extract/to-quote";
import { DocumentImport } from "@/components/document-import";
import { compareQuotes, explainComparison, questionsForContractor } from "@/lib/quotes";
import { formatILS } from "@/lib/money";
import type { Quote } from "@/lib/schemas";

const VAT_LABEL = { included: 'כולל מע"מ', excluded: 'לא כולל מע"מ', unspecified: 'מע"מ לא צוין' } as const;

export default function QuotesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { run, mode } = useStore();
  const [request, setRequest] = useState<{ id: string; status: string } | null>(null);
  const [pubMsg, setPubMsg] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const { project, property } = useProject(id);
  const [approved, setApproved] = useState<string[]>([]);
  const [shareFloor, setShareFloor] = useState(false);
  const [text, setText] = useState("");
  const [name, setName] = useState("");
  const [candidate, setCandidate] = useState<Quote | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [showShare, setShowShare] = useState(false);

  useEffect(() => { const sb = getSupabase(); if (mode === "cloud" && sb) getProjectRequest(sb, id).then(setRequest).catch(() => undefined); }, [mode, id]);
  const cmp = useMemo(() => (project && project.quotes.length ? compareQuotes(project.quotes, project.boq, { unclearFactor: project.assumptions.unclearFactor }) : null), [project]);
  if (!project || !property) return null;
  const share = buildQuoteRequestShare(project, property, { approvedPhotoIds: approved, shareFloorPlan: shareFloor });
  const currentPhotos = project.photos.filter((p) => p.kind === "current");

  async function extract() {
    setErr(null);
    try {
      if (!name.trim()) throw new Error("יש להזין שם קבלן");
      if (text.trim().length < 5) throw new Error("יש להדביק טקסט הצעה");
      const parsed = parseQuoteDocument(text); setWarnings(parsed.warnings); setCandidate(parsed.items.length ? quoteFromParsed(name.trim(), parsed) : null);
      if (!parsed.items.length) throw new Error("לא זוהו שורות מחיר בטקסט. הקלידו שורה לכל סעיף, בצורה: תיאור – סכום.");
    } catch (e) { setErr((e as Error).message); }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardTitle>בקשת הצעות מחיר מקבלנים</CardTitle>
        {!project.boqConfirmed && <Notice tone="warning" className="mb-3">יש לאשר את כתב הכמויות לפני שליחת בקשה לקבלנים.{project.isDemoSample && " בפרויקט הדוגמה ההצעות כבר טעונות להשוואה."}</Notice>}
        <Button variant="secondary" onClick={() => setShowShare((v) => !v)}>{showShare ? "הסתרת תצוגה מקדימה" : "תצוגה מקדימה: מה ישותף עם קבלנים"}</Button>
        {showShare && (
          <div className="mt-4 space-y-3 rounded-xl bg-slate-50 p-4 text-sm" data-testid="share-preview">
            <p><b>אזור כללי בלבד:</b> {share.area} <span className="text-slate-500">(הכתובת המדויקת לא תשותף)</span></p>
            <p><b>חדרים ומידות:</b> {share.rooms.map((r) => `${r.name} (${r.areaSqm} מ״ר, היקף ${r.perimeterM} מ׳, תקרה ${r.ceilingHeightM} מ׳)`).join(" · ")}</p>
            <p><b>היקף עבודה:</b> {project.boq.length} פריטי כתב כמויות · גימור: {project.finish}</p>
            <div><p className="font-bold">תמונות לשיתוף (רק מה שתאשרו):</p>{currentPhotos.length ? currentPhotos.map((p) => (<label key={p.id} className="me-4 inline-flex items-center gap-2"><input type="checkbox" className="accent-brand" checked={approved.includes(p.id)} onChange={() => setApproved(approved.includes(p.id) ? approved.filter((x) => x !== p.id) : [...approved, p.id])} />{p.label}</label>)) : <span className="text-slate-500">אין תמונות מצב קיים</span>}</div>
            {mode === "demo" && <label className="inline-flex items-center gap-2"><input type="checkbox" className="accent-brand" checked={shareFloor} onChange={() => setShareFloor(!shareFloor)} />שיתוף תכנית הקומה המלאה (ברירת מחדל: לא)</label>}
            <p className="text-xs text-slate-500">אינו משותף: כתובת מדויקת, תכנית מלאה (ללא הסכמה), תמונות של חדרים לא קשורים, פרטים אישיים.</p>
            {mode === "cloud" ? (<>
              {pubMsg && <Notice tone={pubMsg.tone}>{pubMsg.text}</Notice>}
              {request?.status === "open" ? <div className="flex items-center gap-3"><Badge tone="success">הבקשה פתוחה לקבלנים מתאימים</Badge><Button size="sm" variant="secondary" onClick={async () => { try { await closeRequest(getSupabase()!, request.id); setRequest({ ...request, status: "closed" }); } catch (e) { setPubMsg({ tone: "danger", text: (e as Error).message }); } }}>סגירת הבקשה</Button></div> :
                <Button disabled={!project.boqConfirmed} data-testid="publish-request" onClick={async () => {
                  try {
                    const paths = project.photos.filter((p) => approved.includes(p.id) && p.storagePath).map((p) => p.storagePath as string);
                    const sb = getSupabase()!;
                    await publishRequest(sb, id, buildRequestPayload(project, property, paths));
                    setRequest(await getProjectRequest(sb, id));
                    setPubMsg({ tone: "success", text: "הבקשה פורסמה. קבלנים מתאימים יראו רק את המידע שמוצג למעלה, ותקבלו התראה כשיגיעו הצעות." });
                  } catch (e) { setPubMsg({ tone: "danger", text: (e as Error).message }); }
                }}><Send className="h-4 w-4" aria-hidden /> פרסום הבקשה לקבלנים</Button>}
              <p className="text-xs text-slate-500">תמונות ישותפו רק אם הועלו לענף האחסון ואושרו למעלה. הבקשה נראית רק לקבלנים שהתחומים ואזורי השירות שלהם תואמים.</p></>) : (<>
              <Button disabled={!project.boqConfirmed} onClick={() => { run((r) => r.updateProject(id, { quotes: project.quotes.length ? project.quotes : demoQuotesForBoq(project.boq), status: "quotes" })); }} data-testid="send-request"><Send className="h-4 w-4" aria-hidden /> שליחת בקשה (הדמיה) וקבלת הצעות דמו</Button>
              <p className="text-xs text-warning">בהדגמה אין שוק קבלנים אמיתי: ההצעות שייטענו הן מדומות ומיידיות.</p></>)}
          </div>)}
        {mode !== "cloud" && !project.quotes.length && <div className="mt-3"><Button onClick={() => run((r) => r.updateProject(id, { quotes: demoQuotesForBoq(project.boq), status: "quotes" }))} data-testid="load-demo-quotes">טעינת הצעות דמו</Button><span className="ms-3 text-xs text-slate-500">הצעות בדיוניות לצורך הדגמת ההשוואה</span></div>}
      </Card>

      <Card>
        <CardTitle>הוספת הצעה חיצונית</CardTitle>
        <p className="mb-3 text-xs text-slate-500">ייבאו PDF או תמונה של ההצעה, או הדביקו את הטקסט. הפענוח מבוסס כללים (לא AI): הוא מזהה שורות מחיר, מע״מ, אחריות, תשלום ותוקף, ותמיד מציג תוצאה לבדיקתכם לפני שהיא נכנסת להשוואה.</p>
        <div className="mb-3"><DocumentImport onText={setText} /></div>
        <div className="grid gap-3 sm:grid-cols-[240px_1fr]"><Field label="שם הקבלן" htmlFor="ext-name"><Input id="ext-name" value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label="טקסט ההצעה" htmlFor="ext-text"><Textarea id="ext-text" value={text} onChange={(e) => setText(e.target.value)} placeholder={'איטום רצפה – 3,000\nריצוף – 4,000\nלא כולל מע"מ'} /></Field></div>
        {err && <p role="alert" className="mt-2 text-sm text-danger">{err}</p>}
        <Button className="mt-3" variant="secondary" onClick={extract}><ClipboardPaste className="h-4 w-4" aria-hidden /> פענוח</Button>
        {candidate && (
          <div className="mt-4 rounded-xl border border-warning/40 bg-warning-50 p-3 text-sm"><p className="font-bold">מועמד לבדיקה — {candidate.contractorName} ({VAT_LABEL[candidate.vat]}){candidate.warrantyMonths !== null && ` · אחריות ${candidate.warrantyMonths} חודשים`}{candidate.durationDays !== null && ` · ${candidate.durationDays} ימי עבודה`}</p>
            {warnings.length > 0 && <ul className="my-2 list-disc space-y-1 ps-5 text-xs text-orange-900">{warnings.map((w) => <li key={w}>{w}</li>)}</ul>}
            <ul className="my-2 list-disc ps-5">{candidate.items.map((i) => <li key={i.id}>{i.description} — {formatILS(i.totalAgorot)} {i.boqKey ? <Badge tone="brand">מופה</Badge> : <Badge tone="warning">לא מופה לכתב כמויות</Badge>}</li>)}</ul>
            <Button onClick={() => { try { run((r) => r.addQuote(id, candidate)); setCandidate(null); setText(""); setName(""); } catch (e) { setErr((e as Error).message); } }}><Check className="h-4 w-4" aria-hidden /> אישור והוספה להשוואה</Button></div>)}
      </Card>

      {cmp ? (
        <>
          <Card data-testid="comparison">
            <CardTitle>השוואת הצעות (מנורמלת מול כתב הכמויות)</CardTitle>
            <TableWrap><table className="w-full min-w-[720px]"><thead><tr><Th>פריט</Th><Th>אומדן כתב כמויות</Th>{project.quotes.map((q) => <Th key={q.id}>{q.contractorName}{q.source === "external" && <Badge className="ms-1">חיצונית</Badge>}{q.source === "marketplace" && <><Badge tone={q.verifiedContractor ? "success" : "neutral"} className="ms-1">{q.verifiedContractor ? "מאומת" : "לא מאומת"}</Badge>{q.contractorId && <Link className="ms-2 text-brand underline" href={`/messages?project=${id}&contractor=${q.contractorId}`}>הודעה</Link>}{q.contractorId && <Link className="ms-2 text-brand underline" href={`/contractors/${q.contractorId}`}>פרופיל וביקורות</Link>}</>}</Th>)}</tr></thead>
              <tbody>
                {cmp.rows.map((r) => (<tr key={r.key}><Td className="font-semibold">{r.category}</Td><Td className="text-slate-500"><span className="num">{formatILS(r.boqMid)}</span></Td>
                  {project.quotes.map((q) => { const c = r.cells[q.id]; return (<Td key={q.id} data-status={c.status} className={cn(c.status === "missing" && "bg-danger-50", c.status === "unclear" && "bg-warning-50")}>
                    {c.status === "missing" ? <><Badge tone="danger">חסר</Badge><p className="mt-1 text-xs">נוספה הערכה, לא אפס</p></> : <><span className="num font-semibold">{formatILS(c.amount ?? 0)}</span>{c.status === "unclear" && <Badge tone="warning" className="ms-1">לא ברור</Badge>}{c.spec && <p className="text-xs text-slate-500">{c.spec}</p>}{c.note && <p className="text-xs text-warning">{c.note}</p>}</>}</Td>); })}</tr>))}
                <tr className="bg-slate-50"><Td className="font-bold">סה״כ כפי שמוצג</Td><Td />{project.quotes.map((q) => <Td key={q.id} className="font-bold"><span className="num" data-testid={`displayed-${q.id}`}>{formatILS(cmp.normalized[q.id].displayedTotal)}</span><p className="text-xs font-normal text-slate-500">{VAT_LABEL[q.vat]}</p></Td>)}</tr>
                <tr><Td className="font-bold">מחיר כולל מע״מ</Td><Td />{project.quotes.map((q) => <Td key={q.id}><span className="num">{formatILS(cmp.normalized[q.id].inclVat)}</span>{cmp.normalized[q.id].vatAssumed && <p className="text-xs text-danger">הנחה: ללא מע״מ</p>}</Td>)}</tr>
                <tr><Td className="font-bold">תוספת לעבודות חסרות/לא ברורות</Td><Td />{project.quotes.map((q) => <Td key={q.id}><span className="num">{formatILS(cmp.analyses[q.id].allowanceInclVat)}</span></Td>)}</tr>
                <tr className="bg-brand-50"><Td className="font-extrabold">עלות מנורמלת מוערכת</Td><Td />{project.quotes.map((q) => <Td key={q.id} className="font-extrabold"><span className="num" data-testid={`adjusted-${q.id}`}>{formatILS(cmp.adjusted[q.id])}</span>{cmp.lowestAdjusted === q.id && <Badge tone="success" className="ms-1">הנמוכה אחרי התאמה</Badge>}{cmp.cheapestDisplayed === q.id && cmp.lowestAdjusted !== q.id && <Badge tone="warning" className="ms-1">הזולה כפי שמוצג</Badge>}</Td>)}</tr>
                <tr><Td className="font-bold">אחריות</Td><Td />{project.quotes.map((q) => <Td key={q.id}>{q.warrantyMonths === null ? <Badge tone="warning">לא צוינה</Badge> : `${q.warrantyMonths} חודשים`}</Td>)}</tr>
                <tr><Td className="font-bold">תנאי תשלום</Td><Td />{project.quotes.map((q) => <Td key={q.id} className="text-xs">{q.paymentTerms}</Td>)}</tr>
                <tr><Td className="font-bold">משך עבודה</Td><Td />{project.quotes.map((q) => <Td key={q.id}>{q.durationDays ? `${q.durationDays} ימים` : "לא צוין"}</Td>)}</tr>
                <tr><Td className="font-bold">החרגות</Td><Td />{project.quotes.map((q) => <Td key={q.id} className="text-xs">{q.exclusions.length ? q.exclusions.join(", ") : "—"}</Td>)}</tr>
                <tr className="no-print"><Td /><Td />{project.quotes.map((q) => <Td key={q.id}><Button size="sm" variant={project.selectedQuoteId === q.id ? "primary" : "secondary"} aria-pressed={project.selectedQuoteId === q.id} data-testid={`select-${q.id}`} onClick={() => run((r) => r.selectQuote(id, project.selectedQuoteId === q.id ? null : q.id))}>{project.selectedQuoteId === q.id ? "נבחרה ✔" : "בחירת הצעה"}</Button></Td>)}</tr>
              </tbody></table></TableWrap>
            {project.quotes.some((q) => q.id === project.selectedQuoteId && q.source === "marketplace") && <Notice tone="success" className="mt-3">ההצעה נבחרה: הקבלן מקבל התראה (ומייל, אם הפעיל), והפרויקט מופיע ברשימת הפרויקטים שאושרו שלו. הוא יראה רק את מה ששיתפתם בבקשה. אפשר לשנות את הבחירה בכל עת.</Notice>}
            <p className="mt-2 text-xs text-slate-500">עבודה חסרה אינה נחשבת כעלות אפס — נוספה הערכה מכתב הכמויות. הבחירה ידנית; המערכת אינה ממליצה על קבלן לפי מחיר בלבד.</p>
          </Card>
          <div className="grid gap-6 lg:grid-cols-2">
            <Card><CardTitle>מחיר מוצג מול מחיר מנורמל</CardTitle><CompareChart budget={project.budgetAgorot} data={project.quotes.map((q) => ({ name: q.contractorName.split("–")[0].trim(), displayed: cmp.normalized[q.id].displayedTotal / 100, adjusted: cmp.adjusted[q.id] / 100 }))} /></Card>
            <Card data-testid="ai-insights"><CardTitle><Lightbulb className="me-1 inline h-4 w-4 text-brand" aria-hidden />תובנות (תבנית דטרמיניסטית, לא AI חי)</CardTitle>
              <ul className="space-y-2 text-sm">{explainComparison(project.quotes, project.boq).map((t, i) => <li key={i} className="leading-relaxed">• {t}</li>)}</ul>
              <div className="mt-4 space-y-3">{project.quotes.map((q) => { const qs = questionsForContractor(q, project.boq); return (<details key={q.id} className="rounded-lg bg-slate-50 p-3 text-sm"><summary className="cursor-pointer font-semibold">שאלות ל{q.contractorName}</summary><ul className="mt-2 list-disc space-y-1 ps-5">{qs.map((x) => <li key={x}>{x}</li>)}</ul></details>); })}</div></Card>
          </div>
          <Card><CardTitle><ShieldAlert className="me-1 inline h-4 w-4 text-warning" aria-hidden />דגלים לפי הצעה</CardTitle>
            <div className="grid gap-4 md:grid-cols-3">{project.quotes.map((q) => (<div key={q.id}><p className="mb-1 font-bold">{q.contractorName}</p><ul className="space-y-1 text-sm">{cmp.analyses[q.id].flags.length ? cmp.analyses[q.id].flags.map((f) => <li key={f.code} className="flex gap-2"><Badge tone={f.severity === "high" ? "danger" : f.severity === "medium" ? "warning" : "neutral"}>{f.severity === "high" ? "גבוה" : f.severity === "medium" ? "בינוני" : "נמוך"}</Badge><span>{f.text}</span></li>) : <li className="text-success">אין דגלים</li>}</ul></div>))}</div></Card>
          <div className="no-print flex justify-end"><a className="text-sm text-brand underline" href={`/projects/${id}/forecast`} data-testid="to-forecast">מעבר לתחזית תקציב ←</a></div>
        </>
      ) : <Notice tone="info">{mode === "cloud" ? "אין הצעות עדיין. פרסמו את הבקשה לקבלנים או הוסיפו הצעה חיצונית — הצעות חדשות יופיעו כאן אוטומטית." : "אין הצעות עדיין. טענו הצעות דמו או הוסיפו הצעה חיצונית."}</Notice>}
    </div>
  );
}
