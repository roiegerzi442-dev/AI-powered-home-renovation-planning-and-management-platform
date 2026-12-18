"use client";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Badge, Button, Card, CardTitle, Field, Input, Notice, PageHeader, Select, TableWrap, Td, Th } from "@/components/ui";
import { useStore } from "@/components/store";
import { usePriceList } from "@/lib/hooks/use-price-list";
import { CALC_CATEGORIES, calculateRenovation, type CalcResult } from "@/lib/calculator";
import { REGIONS, PRICE_DISCLAIMER } from "@/lib/prices";
import { FINISH_LABEL, FINISH_LEVELS, ROOM_TYPES, ROOM_TYPE_LABEL, WORK_LABEL, finishLevelSchema, roomTypeSchema, workCategorySchema } from "@/lib/schemas";
import { formatILS, ils } from "@/lib/money";

const schema = z.object({
  roomType: roomTypeSchema, areaSqm: z.number({ error: "יש להזין שטח" }).positive("השטח חייב להיות חיובי").max(500, "שטח גדול מדי"),
  category: workCategorySchema, finish: finishLevelSchema, regionId: z.string(), budget: z.number().positive("התקציב חייב להיות חיובי").optional().or(z.nan().transform(() => undefined)),
});
type F = z.infer<typeof schema>;

export default function CalculatorPage() {
  const { mode } = useStore();
  const catalog = usePriceList(mode === "cloud");
  const [res, setRes] = useState<{ r: CalcResult; budget?: number } | null>(null);
  const { register, handleSubmit, formState: { errors } } = useForm<F>({ resolver: zodResolver(schema) as never, defaultValues: { roomType: "bathroom", areaSqm: 6, category: "bathroom", finish: "standard", regionId: "center" } });
  return (
    <>
      <PageHeader title="מחשבון שיפוצים" subtitle="אומדן מהיר ועצמאי לפי סוג חדר, שטח, עבודה, גימור ואזור." />
      {mode === "demo" ? <Notice tone="warning" title="נתוני דמו" className="mb-6">{PRICE_DISCLAIMER}</Notice> :
        <Notice tone={catalog.error ? "danger" : "info"} className="mb-6">
          {catalog.error ? <>{catalog.error} <Button variant="secondary" onClick={catalog.retry}>ניסיון חוזר</Button></> : catalog.loading ? "טוען מחירון ארצי…" :
            "האומדן משלב מחירון ארצי כשיש התאמה לפי היקף ויחידה והערכות דמו ליתר העבודות. מקורות המחיר מוצגים בתוצאה."}
        </Notice>}
      <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
        <Card><form className="space-y-4" noValidate aria-label="מחשבון" onSubmit={handleSubmit((v) => setRes({ r: calculateRenovation({ ...v, budgetAgorot: v.budget ? ils(v.budget) : undefined }, catalog.items ?? undefined), budget: v.budget }))}>
          <Field label="סוג חדר" htmlFor="c-room"><Select id="c-room" {...register("roomType")}>{ROOM_TYPES.map((t) => <option key={t} value={t}>{ROOM_TYPE_LABEL[t]}</option>)}</Select></Field>
          <Field label={'שטח (מ"ר)'} error={errors.areaSqm?.message} htmlFor="c-area"><Input id="c-area" type="number" step="0.1" {...register("areaSqm", { valueAsNumber: true })} /></Field>
          <Field label="סוג עבודה" htmlFor="c-cat"><Select id="c-cat" {...register("category")}>{CALC_CATEGORIES.map((c) => <option key={c} value={c}>{WORK_LABEL[c]}</option>)}</Select></Field>
          <Field label="רמת גימור להצגה" htmlFor="c-fin"><Select id="c-fin" {...register("finish")}>{FINISH_LEVELS.map((f) => <option key={f} value={f}>{FINISH_LABEL[f]}</option>)}</Select></Field>
          <Field label="אזור" htmlFor="c-reg"><Select id="c-reg" {...register("regionId")}>{REGIONS.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</Select></Field>
          <Field label="תקציב (אופציונלי, ₪)" error={errors.budget?.message as string | undefined} htmlFor="c-bud"><Input id="c-bud" type="number" {...register("budget", { valueAsNumber: true })} /></Field>
          <Button type="submit" disabled={mode === "cloud" && !catalog.items} className="w-full" data-testid="calc-submit">חישוב</Button></form></Card>
        <div className="space-y-4">
          {!res ? <Card className="text-sm text-slate-500">מלאו את הפרטים ולחצו ״חישוב״.</Card> : (
            <>
              <Card data-testid="calc-result"><CardTitle>טווח כולל משוער (עם תוספת בלת״מ, ללא מע״מ)</CardTitle><p className="text-3xl font-extrabold"><span className="num">{formatILS(res.r.totalMin)} – {formatILS(res.r.totalMax)}</span></p><p className="mt-1 text-sm text-slate-600">אמצע הטווח כולל מע״מ: <b className="num">{formatILS(res.r.totalMidInclVat)}</b></p>
                {res.r.budgetStatus !== "none" && <Badge className="mt-2" tone={res.r.budgetStatus === "within" ? "success" : "danger"}>{res.r.budgetStatus === "within" ? "בתוך התקציב" : "מעל התקציב"}</Badge>}</Card>
              <Card><CardTitle>לפי רמת גימור</CardTitle><TableWrap><table className="w-full"><thead><tr><Th>גימור</Th>{!res.r.catalogUsed && <><Th>עבודה</Th><Th>חומרים</Th></>}<Th>טווח</Th></tr></thead><tbody>{FINISH_LEVELS.map((f) => (<tr key={f}><Td className="font-semibold">{FINISH_LABEL[f]}</Td>{!res.r.catalogUsed && <><Td><span className="num">{formatILS(res.r.levels[f].labor)}</span></Td><Td><span className="num">{formatILS(res.r.levels[f].material)}</span></Td></>}<Td><span className="num">{formatILS(res.r.levels[f].min)} – {formatILS(res.r.levels[f].max)}</span></Td></tr>))}</tbody></table></TableWrap>
                <p className="mt-2 text-sm">תוספת בלת״מ: <b className="num">{formatILS(res.r.allowance)}</b></p></Card>
              <Notice tone="info" title="הנחות">{res.r.assumptions.map((a) => <p key={a}>• {a}</p>)}</Notice>
            </>)}
        </div>
      </div>
    </>
  );
}
