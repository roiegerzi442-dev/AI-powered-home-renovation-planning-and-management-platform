"use client";
import { use, useState } from "react";
import { ArrowDown, ArrowUp, CheckCheck, Plus, Printer, Trash2 } from "lucide-react";
import { useStore } from "@/components/store";
import { useProject } from "@/lib/hooks/use-project";
import { Badge, Button, Card, Input, LinkButton, Notice, Select, TableWrap, Td, Th } from "@/components/ui";
import { boqTotals, confirmAll, itemRange, moveItem, needsConfirmation } from "@/lib/boq";
import { withWaste } from "@/lib/geometry";
import { formatILS, formatNumber, ils } from "@/lib/money";
import { FINISH_MULT, PRICE_BOOK, PRICE_DISCLAIMER, priceByKey } from "@/lib/prices";
import type { BoqItem } from "@/lib/schemas";
import { usePriceList } from "@/lib/hooks/use-price-list";
import { isEstimable, priceToBoqItem, REAL_PRICES_DISCLAIMER } from "@/lib/catalog";

const SRC = { measured: "נמדד", derived: "נגזר ממידות", lump_estimate: "הערכה פאושלית", user: "הוזן ע״י המשתמש" } as const;
const CONF = { high: ["גבוה", "success"], medium: ["בינוני", "warning"], low: ["נמוך", "danger"] } as const;

export default function BoqPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { run, mode } = useStore();
  const real = usePriceList(mode === "cloud");
  const realItems = real.items?.filter(isEstimable) ?? null;
  const [addReal, setAddReal] = useState("");
  const { project } = useProject(id);
  const [addKey, setAddKey] = useState(PRICE_BOOK[0].key);
  if (!project) return null;
  const items = project.boq;
  const save = (boq: BoqItem[], extra: object = {}) => run((r) => r.updateProject(id, { boq, ...extra }));
  const t = boqTotals(items);
  const pending = needsConfirmation(items);

  const setQty = (i: BoqItem, q: number) => {
    if (!(q >= 0)) return;
    save(items.map((x) => (x.id === i.id ? { ...x, quantity: q, materialQuantity: x.materialUnit ? withWaste(q, x.wastePct) : null, quantitySource: "user", verification: "confirmed", confidence: "high" } : x)), { boqConfirmed: false });
  };
  const addFromCatalog = () => {
    const p = realItems?.find((x) => x.id === addReal);
    if (!p) return;
    const seed = `user-${crypto.randomUUID()}`;
    const it = priceToBoqItem(p, seed, items[0]?.roomIds ?? []);
    if (it) { save([...items, it], { boqConfirmed: false }); setAddReal(""); }
  };
  const add = () => {
    const e = priceByKey(addKey), m = FINISH_MULT[project.finish];
    const it: BoqItem = { id: `boq-user-${Date.now()}`, key: e.key, category: e.category, description: e.description, unit: e.unit, quantity: 1, materialQuantity: e.material ? withWaste(1, e.wastePct) : null, wastePct: e.wastePct,
      laborUnit: [ils(e.labor[0] * m.labor), ils(e.labor[1] * m.labor)], materialUnit: e.material ? [ils(e.material[0] * m.material), ils(e.material[1] * m.material)] : null,
      quantitySource: "user", confidence: "medium", verification: "needs_confirmation", notes: "נוסף ידנית — יש להזין כמות ולאשר.", roomIds: items[0]?.roomIds ?? [] };
    save([...items, it], { boqConfirmed: false });
  };

  return (
    <div className="space-y-4">
      <Notice tone="warning" title="אומדן ראשוני להמחשה">{realItems ? "מקור המחיר מצוין בפריטי המחירון הארצי. פריטים מהמחירון המובנה הם הערכות דמו. " : PRICE_DISCLAIMER} כמויות פאושליות (אינסטלציה, חשמל, מטבח) הן הערכה בלבד ודורשות אישורכם.</Notice>
      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold">כתב כמויות ראשוני</h2>
          <div className="no-print flex flex-wrap gap-2"><Button variant="secondary" onClick={() => window.print()}><Printer className="h-4 w-4" aria-hidden /> הדפסה / שמירה כ-PDF</Button>
            <Button variant="soft" disabled={!pending.length} onClick={() => save(confirmAll(items))} data-testid="confirm-uncertain"><CheckCheck className="h-4 w-4" aria-hidden /> אישור כמויות לא ודאיות ({pending.length})</Button></div></div>
        <TableWrap><table className="w-full min-w-[900px]" data-testid="boq-table"><thead><tr><Th>#</Th><Th>קטגוריה</Th><Th>תיאור</Th><Th>כמות</Th><Th>יח׳</Th><Th>מחיר יח׳ (עבודה / חומר)</Th><Th>סה״כ משוער (ללא מע״מ)</Th><Th>מקור כמות</Th><Th>ודאות</Th><Th><span className="sr-only">פעולות</span></Th></tr></thead>
          <tbody>{items.map((i, n) => { const r = itemRange(i); return (
            <tr key={i.id} className={i.verification === "needs_confirmation" ? "bg-warning-50/40" : ""}>
              <Td className="text-slate-400">{n + 1}</Td><Td className="font-semibold">{i.category}</Td>
              <Td>{i.description}<p className="mt-0.5 text-xs text-slate-500">{i.notes}</p>{i.materialQuantity !== null && <p className="text-xs text-slate-500">כמות חומר כולל פחת {Math.round(i.wastePct * 100)}%: {formatNumber(i.materialQuantity)}</p>}</Td>
              <Td><Input type="number" step="0.01" min={0} aria-label={`כמות ${i.category}`} className="h-8 w-24" defaultValue={i.quantity} key={`${i.id}-${i.quantity}`} onBlur={(e) => Number(e.target.value) !== i.quantity && setQty(i, Number(e.target.value))} /></Td>
              <Td>{i.unit}</Td>
              <Td className="text-xs"><span className="num">{formatILS(i.laborUnit[0])}–{formatILS(i.laborUnit[1])}</span>{i.materialUnit && <><br /><span className="num">{formatILS(i.materialUnit[0])}–{formatILS(i.materialUnit[1])}</span></>}</Td>
              <Td className="font-semibold"><span className="num">{formatILS(r.min)} – {formatILS(r.max)}</span></Td>
              <Td className="text-xs">{SRC[i.quantitySource]}<br />{i.verification === "needs_confirmation" ? <Badge tone="warning">דורש אישור</Badge> : i.verification === "confirmed" ? <Badge tone="success">אושר</Badge> : <Badge>אוטומטי</Badge>}</Td>
              <Td><Badge tone={CONF[i.confidence][1]}>{CONF[i.confidence][0]}</Badge></Td>
              <Td className="no-print whitespace-nowrap"><button aria-label="הזזה למעלה" onClick={() => save(moveItem(items, n, n - 1))} className="p-1"><ArrowUp className="h-4 w-4" /></button><button aria-label="הזזה למטה" onClick={() => save(moveItem(items, n, n + 1))} className="p-1"><ArrowDown className="h-4 w-4" /></button><button aria-label={`מחיקת ${i.category}`} onClick={() => save(items.filter((x) => x.id !== i.id), { boqConfirmed: false })} className="p-1 text-danger"><Trash2 className="h-4 w-4" /></button></Td></tr>); })}</tbody>
          <tfoot><tr><Td colSpan={6} className="font-bold">סה״כ משוער ללא מע״מ</Td><Td className="font-extrabold" colSpan={4}><span className="num" data-testid="boq-total">{formatILS(t.min)} – {formatILS(t.max)}</span></Td></tr>
            <tr><Td colSpan={6} className="font-bold">סה״כ משוער כולל מע״מ (18%)</Td><Td className="font-extrabold" colSpan={4}><span className="num">{formatILS(t.minInclVat)} – {formatILS(t.maxInclVat)}</span> <span className="text-xs font-normal text-slate-500">· אמצע {formatILS(t.midInclVat)}</span></Td></tr></tfoot></table></TableWrap>
        <div className="no-print mt-4 flex flex-wrap items-center gap-2"><Select aria-label="הוספת פריט" value={addKey} onChange={(e) => setAddKey(e.target.value)} className="max-w-xs">{PRICE_BOOK.map((p) => <option key={p.key} value={p.key}>{p.category} — {p.description}</option>)}</Select><Button variant="secondary" onClick={add}><Plus className="h-4 w-4" aria-hidden /> הוספת פריט</Button></div>
        {realItems && <div className="no-print mt-3 flex flex-wrap items-center gap-2"><Select aria-label="הוספה מהמחירון הארצי" value={addReal} onChange={(e) => setAddReal(e.target.value)} className="max-w-md" data-testid="catalog-select"><option value="">הוספה מהמחירון הארצי…</option>{realItems.map((p) => <option key={p.id} value={p.id}>{p.category} — {p.name} ({p.unit})</option>)}</Select><Button variant="secondary" disabled={!addReal} onClick={addFromCatalog}><Plus className="h-4 w-4" aria-hidden /> הוספה מהמחירון</Button><p className="w-full text-xs text-slate-500">{REAL_PRICES_DISCLAIMER}</p></div>}
      </Card>
      <Card className="no-print flex flex-wrap items-center justify-between gap-3">
        {project.boqConfirmed ? <p className="font-semibold text-success">כתב הכמויות אושר ✔ — ניתן לעבור להשוואת הצעות.</p> : <p className="text-sm text-slate-600">{pending.length ? `יש ${pending.length} פריטים הדורשים אישור לפני אישור כתב הכמויות.` : "בדקו את הכמויות ואשרו את כתב הכמויות."}</p>}
        <div className="flex gap-2"><Button disabled={project.boqConfirmed || pending.length > 0 || !items.length} onClick={() => save(items, { boqConfirmed: true })} data-testid="confirm-boq">אישור כתב הכמויות</Button>
          <LinkButton href={`/projects/${id}/quotes`} variant="secondary" data-testid="to-quotes">להצעות מחיר</LinkButton></div>
      </Card>
    </div>
  );
}
