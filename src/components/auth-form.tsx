"use client";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button, Card, Field, Input, LinkButton, Notice } from "./ui";

const login = z.object({ email: z.string().min(1, "יש להזין אימייל").email("כתובת אימייל לא תקינה"), password: z.string().min(8, "הסיסמה חייבת להכיל לפחות 8 תווים") });
const register = login.extend({ name: z.string().min(2, "יש להזין שם"), role: z.enum(["owner", "contractor"]) });

export function AuthForm({ mode, role }: { mode: "login" | "register"; role?: string }) {
  const [shown, setShown] = useState(false);
  const schema = mode === "login" ? login : register;
  const { register: reg, handleSubmit, formState: { errors } } = useForm<z.infer<typeof register>>({ resolver: zodResolver(schema) as never, defaultValues: { role: role === "contractor" ? "contractor" : "owner" } });
  return (
    <Card className="space-y-4">
      <h1 className="text-xl font-extrabold">{mode === "login" ? "התחברות" : "יצירת חשבון"}</h1>
      <Notice tone="warning" title="אימות אמיתי טרם הופעל">התחברות והרשמה באמצעות Supabase (אימייל/סיסמה, Google) יוטמעו בשלב 2 ודורשים הגדרת פרויקט Supabase (ראו README). בינתיים אפשר להשתמש במצב הדגמה.</Notice>
      <form className="space-y-4" noValidate onSubmit={handleSubmit(() => setShown(true))} aria-label={mode === "login" ? "טופס התחברות" : "טופס הרשמה"}>
        {mode === "register" && <><Field label="שם מלא" error={errors.name?.message} htmlFor="a-name"><Input id="a-name" {...reg("name")} autoComplete="name" /></Field>
          <fieldset><legend className="mb-1 text-sm font-medium">סוג חשבון</legend><div className="grid grid-cols-2 gap-2">{[["owner", "בעל נכס"], ["contractor", "קבלן"]].map(([v, l]) => <label key={v} className="cursor-pointer rounded-xl border-2 border-slate-100 p-3 text-center text-sm font-semibold has-[:checked]:border-brand has-[:checked]:bg-brand-50"><input type="radio" value={v} className="sr-only" {...reg("role")} />{l}</label>)}</div></fieldset></>}
        <Field label="אימייל" error={errors.email?.message} htmlFor="a-email"><Input id="a-email" type="email" autoComplete="email" dir="ltr" {...reg("email")} /></Field>
        <Field label="סיסמה" error={errors.password?.message} htmlFor="a-pass"><Input id="a-pass" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} dir="ltr" {...reg("password")} /></Field>
        <Button type="submit" className="w-full">{mode === "login" ? "התחברות" : "הרשמה"}</Button>
      </form>
      {shown && <Notice tone="danger">לא ניתן להשלים: שירות האימות אינו מוגדר בגרסה זו. לא נשמר שום מידע.</Notice>}
      <LinkButton href="/dashboard" variant="soft" className="w-full" data-testid="enter-demo">כניסה למצב הדגמה</LinkButton>
      <p className="text-center text-sm text-slate-500">{mode === "login" ? <>אין חשבון? <Link className="text-brand underline" href="/register">הרשמה</Link></> : <>כבר רשומים? <Link className="text-brand underline" href="/login">התחברות</Link></>}</p>
    </Card>
  );
}
