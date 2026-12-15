"use client";
import { useMemo, useState } from "react";
import { Badge, Card, Input, Notice, PageHeader, Select, TableWrap, Td, Th } from "@/components/ui";
import { FINISH_MULT, PRICE_BOOK, PRICE_DISCLAIMER, REGIONS } from "@/lib/prices";
import { FINISH_LABEL, FINISH_LEVELS, type FinishLevel } from "@/lib/schemas";
import { formatILS, ils } from "@/lib/money";

export default function MarketPrices() {
  const [q, setQ] = useState(""); const [region, setRegion] = useState("center"); const [finish, setFinish] = useState<FinishLevel>("standard");
  const mult = REGIONS.find((r) => r.id === region)?.mult ?? 1, fm = FINISH_MULT[finish];
  const rows = useMemo(() => PRICE_BOOK.filter((p) => !q || `${p.category} ${p.description}`.includes(q)).map((p) => {
    const lo = p.labor[0] * fm.labor + (p.material ? p.material[0] * fm.material : 0), hi = p.labor[1] * fm.labor + (p.material ? p.material[1] * fm.material : 0);
    return { p, min: ils(lo * mult), max: ils(hi * mult), med: ils(((lo + hi) / 2) * mult) };
  }), [q, mult, fm]);
  return (
    <>
      <PageHeader title="מאגר מחירים" subtitle="חיפוש מחירי עבודות לפי אזור ורמת גימור." />
      <Notice tone="warning" title="נתוני דמו להמחשה בלבד" className="mb-4">{PRICE_DISCLAIMER} רשומות מאומתות יישמרו בנפרד בעתיד, ונתוני הצעות יצטרפו רק בהסכמה מפורשת ובצורה אנונימית. תשלום של קבלנים לא ישפיע על המחירים.</Notice>
      <Card className="mb-4 grid gap-3 sm:grid-cols-3"><Input aria-label="חיפוש" placeholder="חיפוש עבודה…" value={q} onChange={(e) => setQ(e.target.value)} /><Select aria-label="אזור" value={region} onChange={(e) => setRegion(e.target.value)}>{REGIONS.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</Select><Select aria-label="גימור" value={finish} onChange={(e) => setFinish(e.target.value as FinishLevel)}>{FINISH_LEVELS.map((f) => <option key={f} value={f}>{FINISH_LABEL[f]}</option>)}</Select></Card>
      <TableWrap><table className="w-full min-w-[820px] bg-surface" data-testid="price-table"><thead><tr><Th>קטגוריה</Th><Th>פריט</Th><Th>יחידה</Th><Th>מינימום</Th><Th>ממוצע</Th><Th>מקסימום</Th><Th>גודל מדגם</Th><Th>מקור</Th><Th>עודכן</Th><Th>סטטוס</Th></tr></thead>
        <tbody>{rows.map(({ p, min, max, med }) => <tr key={p.key}><Td className="font-semibold">{p.category}</Td><Td>{p.description}</Td><Td>{p.unit}</Td><Td><span className="num">{formatILS(min)}</span></Td><Td><span className="num">{formatILS(med)}</span></Td><Td><span className="num">{formatILS(max)}</span></Td><Td>—</Td><Td className="text-xs">הערכת דמו</Td><Td className="text-xs">—</Td><Td><Badge tone="warning">דמו – לא מאומת</Badge></Td></tr>)}</tbody></table></TableWrap>
      {!rows.length && <p className="p-6 text-center text-sm text-slate-500">לא נמצאו תוצאות</p>}
    </>
  );
}
