"use client";
import { Bar, BarChart, CartesianGrid, Cell, Legend, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatILS } from "@/lib/money";

const v = (n: string) => `rgb(var(--${n}))`;
const COLORS = { brand: v("brand"), navy: v("ink"), ok: v("success"), warn: v("warning"), bad: v("danger"), muted: v("slate-300") };
const GRID = v("slate-200"), TICK = { fontSize: 12, fill: v("slate-500") };
const TIP = { contentStyle: { background: v("surface"), border: `1px solid ${v("slate-200")}`, borderRadius: 12, color: v("ink") }, labelStyle: { color: v("ink") }, cursor: { fill: "rgb(var(--brand) / .08)" } };
const fmt = (v: unknown) => formatILS(Math.round(Number(v) * 100));
const axis = (v: number) => (v >= 1000 ? `${Math.round(v / 1000)}K` : String(v));

export function CompareChart({ data, budget }: { data: { name: string; displayed: number; adjusted: number }[]; budget: number }) {
  return (
    <div className="h-72 w-full" dir="ltr" role="img" aria-label="גרף השוואת הצעות: מחיר מוצג מול מחיר מנורמל">
      <ResponsiveContainer><BarChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke={GRID} /><XAxis dataKey="name" tick={TICK} /><YAxis tickFormatter={axis} tick={TICK} /><Tooltip formatter={fmt} {...TIP} /><Legend wrapperStyle={{ color: v("slate-600"), fontSize: 12 }} />
        <ReferenceLine y={budget / 100} stroke={COLORS.bad} strokeDasharray="5 4" label={{ value: "תקציב", fill: COLORS.bad, fontSize: 12 }} />
        <Bar dataKey="displayed" name="מחיר מוצג" fill={COLORS.muted} radius={[6, 6, 0, 0]} /><Bar dataKey="adjusted" name="מחיר מנורמל כולל מע״מ ועבודות חסרות" fill={COLORS.brand} radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer>
    </div>
  );
}

export function ScenarioChart({ data, budget }: { data: { name: string; value: number }[]; budget: number }) {
  return (
    <div className="h-64 w-full" dir="ltr" role="img" aria-label="גרף תרחישי תחזית מול תקציב">
      <ResponsiveContainer><BarChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke={GRID} /><XAxis dataKey="name" tick={TICK} /><YAxis tickFormatter={axis} tick={TICK} domain={[0, "auto"]} /><Tooltip formatter={fmt} {...TIP} />
        <ReferenceLine y={budget / 100} stroke={COLORS.navy} strokeDasharray="5 4" label={{ value: "תקציב", fontSize: 12 }} />
        <Bar dataKey="value" name="תחזית עלות סופית" radius={[6, 6, 0, 0]}>{data.map((d) => <Cell key={d.name} fill={d.value > budget / 100 ? COLORS.bad : COLORS.ok} />)}</Bar></BarChart></ResponsiveContainer>
    </div>
  );
}

export function BudgetChart({ data }: { data: { name: string; budget: number; forecast: number | null }[] }) {
  return (
    <div className="h-64 w-full" dir="ltr" role="img" aria-label="גרף תקציב מול תחזית לפי פרויקט">
      <ResponsiveContainer><BarChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke={GRID} /><XAxis dataKey="name" tick={TICK} /><YAxis tickFormatter={axis} tick={TICK} /><Tooltip formatter={fmt} {...TIP} /><Legend wrapperStyle={{ color: v("slate-600"), fontSize: 12 }} />
        <Bar dataKey="budget" name="תקציב" fill={COLORS.muted} radius={[6, 6, 0, 0]} /><Bar dataKey="forecast" name="תחזית" fill={COLORS.brand} radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer>
    </div>
  );
}
