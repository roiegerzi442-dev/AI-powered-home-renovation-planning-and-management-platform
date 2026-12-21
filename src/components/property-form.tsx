"use client";
import { ALL_CITIES } from "@/lib/cities";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { propertyFormSchema, type PropertyForm } from "@/lib/schemas";
import { Button, Field, Input, Select } from "./ui";

const TYPES = [["apartment", "דירה"], ["garden_apartment", "דירת גן"], ["penthouse", "פנטהאוז"], ["house", "בית פרטי"], ["other", "אחר"]] as const;

export function PropertyFormView({ defaults, submitLabel, onSubmit }: { defaults?: Partial<PropertyForm>; submitLabel: string; onSubmit: (v: PropertyForm) => void }) {
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<PropertyForm>({
    resolver: zodResolver(propertyFormSchema) as never,
    defaultValues: { type: "apartment", floor: 1, totalAreaSqm: 80, roomsCount: 3, constructionYear: 2000, defaultCeilingHeightM: 2.6, name: "", address: "", city: "", ...defaults },
  });
  const num = { valueAsNumber: true } as const;
  return (
    <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4 sm:grid-cols-2" noValidate aria-label="פרטי נכס">
      <Field label="שם הנכס" error={errors.name?.message} htmlFor="p-name"><Input id="p-name" {...register("name")} placeholder="למשל: דירה ברחוב הרצל" /></Field>
      <Field label="סוג נכס" htmlFor="p-type"><Select id="p-type" {...register("type")}>{TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></Field>
      <Field label="כתובת" error={errors.address?.message} htmlFor="p-addr"><Input id="p-addr" {...register("address")} /></Field>
      <Field label="עיר" error={errors.city?.message} htmlFor="p-city"><Input id="p-city" list="city-list" {...register("city")} /><datalist id="city-list">{ALL_CITIES.map((c) => <option key={c} value={c} />)}</datalist></Field>
      <Field label="קומה" error={errors.floor?.message} htmlFor="p-floor"><Input id="p-floor" type="number" {...register("floor", num)} /></Field>
      <Field label={'שטח כולל (מ"ר)'} error={errors.totalAreaSqm?.message} htmlFor="p-area"><Input id="p-area" type="number" step="0.1" {...register("totalAreaSqm", num)} /></Field>
      <Field label="מספר חדרים" error={errors.roomsCount?.message} htmlFor="p-rooms"><Input id="p-rooms" type="number" step="0.5" {...register("roomsCount", num)} /></Field>
      <Field label="שנת בנייה" error={errors.constructionYear?.message} htmlFor="p-year"><Input id="p-year" type="number" {...register("constructionYear", num)} /></Field>
      <Field label="גובה תקרה ברירת מחדל (מ׳)" error={errors.defaultCeilingHeightM?.message} htmlFor="p-ceil"><Input id="p-ceil" type="number" step="0.05" {...register("defaultCeilingHeightM", num)} /></Field>
      <div className="flex items-end"><Button type="submit" disabled={isSubmitting} className="w-full sm:w-auto">{submitLabel}</Button></div>
    </form>
  );
}
