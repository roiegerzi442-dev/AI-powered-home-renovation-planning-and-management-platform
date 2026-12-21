"use client";
import { use, useState } from "react";
import { Check, X } from "lucide-react";
import { useStore } from "@/components/store";
import { useProject } from "@/lib/hooks/use-project";
import { Badge, Button, Card, CardTitle, Field, Input, Notice, Select, Stat, TableWrap, Td, Textarea, Th } from "@/components/ui";
import { formatILS, ils, sum } from "@/lib/money";
import { reconcileInvoice, type InvoiceLine } from "@/lib/invoice";
import { parseQuoteDocument } from "@/lib/extract/quote-parser";
import { DocumentImport } from "@/components/document-import";
import { forecastInputFor, scenariosFor, selectedQuote } from "@/lib/project-finance";

const STATUS_LABEL = { within_contract: ["בתוך החוזה", "success"], exceeds_contract: ["חורג מהחוזה", "danger"], not_in_contract: ["לא בחוזה", "danger"], covered_by_change_order: ["מכוסה בשינוי מאושר", "success"] } as const;

export default function ManagePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { run } = useStore();
  const { project } = useProject(id);
  const [coTitle, setCoTitle] = useState(""); const [coAmt, setCoAmt] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [inv, setInv] = useState<{ key: string; desc: string; amt: string; vatIncl: boolean }>({ key: "", desc: "", amt: "", vatIncl: true });
  const [lines, setLines] = useState<InvoiceLine[]>([]);
  const [confirmed, setConfirmed] = useState(false);
  const [invText, setInvText] = useState("");
  const [invWarn, setInvWarn] = useState<string[]>([]);
  if (!project) return null;
  const quote = selectedQuote(project);
  const guard = (fn: () => void) => { try { setErr(null); fn(); } catch (e) { setErr((e as Error).message); } };
  const paid = sum(project.payments.map((p) => p.amountAgorot));
  const expected = quote ? scenariosFor(project, quote).expected : null;
  const rec = quote && lines.length ? reconcileInvoice({ id: "draft", contractor: quote.contractorName, lines, vatIncluded: inv.vatIncl, confirmed }, quote, project.changeOrders) : null;

  return (
    <div className="space-y-6">
      {!quote && <Notice tone="warning">בחרו הצעה במסך ההשוואה כדי להפעיל ניהול פרויקט מלא (חשבוניות והשוואה לחוזה).</Notice>}
      {err && <Notice tone="danger">{err}</Notice>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="תקציב מאושר" value={formatILS(project.budgetAgorot)} />
        <Stat label="הצעה מאושרת" value={quote ? formatILS(scenariosFor(project, quote).expected.quoteTotal) : "—"} />
        <Stat label="שולם בפועל" value={formatILS(paid)} />
        <Stat label="התחייבויות פתוחות (צפוי)" value={expected ? formatILS(expected.outstanding) : "—"} />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card><CardTitle>אבני דרך</CardTitle>
          <ul className="space-y-2">{project.milestones.length === 0 && <li className="text-sm text-slate-400">אין אבני דרך</li>}{project.milestones.map((m) => (
            <li key={m.id}><label className="flex cursor-pointer items-center gap-3 text-sm"><input type="checkbox" className="h-4 w-4 accent-brand" checked={m.done} onChange={() => run((r) => r.updateProject(id, { milestones: project.milestones.map((x) => (x.id === m.id ? { ...x, done: !x.done } : x)) }))} /><span className={m.done ? "line-through text-slate-400" : "font-medium"}>{m.title}</span><span className="ms-auto text-xs text-slate-500">{m.dueDate}</span></label></li>))}</ul></Card>
        <Card><CardTitle>שינויים בהיקף (Change Orders)</CardTitle>
          <ul className="mb-3 space-y-2">{project.changeOrders.length === 0 && <li className="text-sm text-slate-400">אין שינויים</li>}{project.changeOrders.map((c) => (
            <li key={c.id} className="flex items-center gap-2 text-sm"><span className="flex-1 font-medium">{c.title}</span><span className="num">{formatILS(c.amountAgorot)}</span>
              {c.status === "pending" ? <><Button size="sm" variant="soft" aria-label={`אישור ${c.title}`} onClick={() => run((r) => r.setChangeOrderStatus(id, c.id, "approved"))}><Check className="h-4 w-4" /></Button><Button size="sm" variant="ghost" aria-label={`דחיית ${c.title}`} onClick={() => run((r) => r.setChangeOrderStatus(id, c.id, "rejected"))}><X className="h-4 w-4" /></Button></> : <Badge tone={c.status === "approved" ? "success" : "danger"}>{c.status === "approved" ? "אושר" : "נדחה"}</Badge>}</li>))}</ul>
          <div className="grid grid-cols-[1fr_110px_auto] items-end gap-2"><Field label="תיאור" htmlFor="co-t"><Input id="co-t" value={coTitle} onChange={(e) => setCoTitle(e.target.value)} /></Field><Field label="סכום ₪" htmlFor="co-a"><Input id="co-a" type="number" value={coAmt} onChange={(e) => setCoAmt(e.target.value)} /></Field>
            <Button variant="secondary" onClick={() => guard(() => { run((r) => r.addChangeOrder(id, coTitle, ils(Number(coAmt)))); setCoTitle(""); setCoAmt(""); })}>הוספה</Button></div>
          <p className="mt-2 text-xs text-slate-500">רק שינויים שאושרו נכנסים לתחזית התקציב.</p></Card>
      </div>
      <Card><CardTitle>חשבוניות והתאמה לחוזה</CardTitle>
        <Notice tone="info" className="mb-3">אפשר לייבא חשבונית מ-PDF/תמונה/טקסט — הפענוח מבוסס כללים (לא AI) ותמיד מוצג לבדיקה. חשבונית שלא אושרה אינה משפיעה על הרשומות הכספיות.</Notice>
        <div className="mb-4 space-y-2"><DocumentImport onText={setInvText} label="ייבוא חשבונית (PDF או תמונה)" />
          <Textarea aria-label="טקסט החשבונית" placeholder={"הדביקו כאן את טקסט החשבונית, שורה לכל סעיף: תיאור – סכום"} value={invText} onChange={(e) => setInvText(e.target.value)} />
          <Button variant="secondary" disabled={!invText.trim() || !quote} onClick={() => { const p = parseQuoteDocument(invText); setInvWarn(p.warnings); if (p.vat !== "unspecified") setInv({ ...inv, vatIncl: p.vat === "included" }); setLines(p.items.map((i) => ({ description: i.description, boqKey: i.boqKey && quote?.items.some((q) => q.boqKey === i.boqKey) ? i.boqKey : null, amountAgorot: i.totalAgorot }))); setConfirmed(false); }}>פענוח לשורות</Button>
          {invWarn.length > 0 && <ul className="list-disc space-y-1 ps-5 text-xs text-orange-900">{invWarn.map((w) => <li key={w}>{w}</li>)}</ul>}</div>
        <div className="grid items-end gap-2 sm:grid-cols-[1fr_1fr_130px_auto]">
          <Field label="סעיף בחוזה" htmlFor="i-k"><Select id="i-k" value={inv.key} onChange={(e) => { const it = quote?.items.find((x) => x.boqKey === e.target.value); setInv({ ...inv, key: e.target.value, desc: it?.description ?? inv.desc }); }}><option value="">— סעיף חדש (לא בחוזה) —</option>{quote?.items.map((i) => <option key={i.id} value={i.boqKey ?? ""}>{i.description}</option>)}</Select></Field>
          <Field label="תיאור" htmlFor="i-d"><Input id="i-d" value={inv.desc} onChange={(e) => setInv({ ...inv, desc: e.target.value })} /></Field>
          <Field label="סכום ₪" htmlFor="i-a"><Input id="i-a" type="number" value={inv.amt} onChange={(e) => setInv({ ...inv, amt: e.target.value })} /></Field>
          <Button variant="secondary" disabled={!quote} onClick={() => guard(() => { if (!inv.desc.trim() || !(Number(inv.amt) > 0)) throw new Error("יש להזין תיאור וסכום חיובי"); setLines([...lines, { description: inv.desc.trim(), boqKey: inv.key || null, amountAgorot: ils(Number(inv.amt)) }]); setConfirmed(false); setInv({ ...inv, desc: "", amt: "", key: "" }); })}>הוספת שורה</Button></div>
        <label className="mt-2 flex items-center gap-2 text-sm"><input type="checkbox" className="accent-brand" checked={inv.vatIncl} onChange={(e) => setInv({ ...inv, vatIncl: e.target.checked })} />הסכומים כוללים מע״מ</label>
        {rec && (<div className="mt-4"><TableWrap><table className="w-full"><thead><tr><Th>שורה</Th><Th>סכום (כולל מע״מ)</Th><Th>בחוזה</Th><Th>סטטוס</Th></tr></thead><tbody>{rec.lines.map((l, i) => <tr key={i}><Td>{l.description}</Td><Td><span className="num">{formatILS(l.amountAgorot)}</span></Td><Td>{l.contractAmount === null ? "—" : <span className="num">{formatILS(l.contractAmount)}</span>}</Td><Td><Badge tone={STATUS_LABEL[l.status][1]}>{STATUS_LABEL[l.status][0]}</Badge></Td></tr>)}</tbody></table></TableWrap>
          {rec.unapprovedExtra > 0 && <Notice tone="danger" className="mt-3">סכום חריג שאינו מכוסה בחוזה או בשינוי מאושר: {formatILS(rec.unapprovedExtra)}. מומלץ לברר לפני תשלום.</Notice>}
          <div className="mt-3 flex gap-2"><Button disabled={confirmed} onClick={() => setConfirmed(true)}>אישור נתוני החשבונית</Button>
            <Button variant="soft" disabled={!confirmed} onClick={() => { run((r) => r.updateProject(id, { payments: [...project.payments, { id: `pay-${Date.now()}`, label: `חשבונית — ${quote?.contractorName}`, amountAgorot: rec.totalInclVat, date: new Date().toISOString().slice(0, 10) }] })); setLines([]); setConfirmed(false); }}>רישום תשלום</Button></div></div>)}
        {project.payments.length > 0 && <div className="mt-4"><p className="mb-1 text-sm font-bold">תשלומים שנרשמו</p><ul className="text-sm">{project.payments.map((p) => <li key={p.id} className="flex justify-between border-b border-slate-100 py-1"><span>{p.label} <span className="text-xs text-slate-500">({p.date})</span></span><span className="num font-semibold">{formatILS(p.amountAgorot)}</span></li>)}</ul></div>}
      </Card>
      <Card className="text-sm text-slate-500"><b>עדיין לא זמין:</b> תקשורת עם הקבלן, תמונות לפני/אחרי, שמירת היסטוריית שיפוץ בסיום הפרויקט (שלבים 4–5).</Card>
    </div>
  );
}
