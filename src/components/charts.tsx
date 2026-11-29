"use client";
import { Bar, BarChart, CartesianGrid, Cell, Legend, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatILS } from "@/lib/money";

const COLORS = { brand: "#7047EB", navy: "#151C32", ok: "#16A34A", warn: "#EA8A0C", bad: "#DC2626", muted: "#CDBDF9" };
const fmt = (v: unknown) => formatILS(Math.round(Number(v) * 100));
const axis = (v: number) => (v >= 1000 ? `${Math.round(v / 1000)}K` : String(v));

export function CompareChart({ data, budget }: { data: { name: string; displayed: number; adjusted: number }[]; budget: number }) {
  return (
    <div className="h-72 w-full" dir="ltr" role="img" aria-label="גרף השוואת הצעות: מחיר מוצג מול מחיר מנורמל">
      <ResponsiveContainer><BarChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="name" tick={{ fontSize: 12 }} /><YAxis tickFormatter={axis} tick={{ fontSize: 12 }} /><Tooltip formatter={fmt} /><Legend />
        <ReferenceLine y={budget / 100} stroke={COLORS.bad} strokeDasharray="5 4" label={{ value: "תקציב", fill: COLORS.bad, fontSize: 12 }} />
        <Bar dataKey="displayed" name="מחיר מוצג" fill={COLORS.muted} radius={[6, 6, 0, 0]} /><Bar dataKey="adjusted" name="מחיר מנורמל כולל מע״מ ועבודות חסרות" fill={COLORS.brand} radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer>
    </div>
  );
}

export function ScenarioChart({ data, budget }: { data: { name: string; value: number }[]; budget: number }) {
  return (
    <div className="h-64 w-full" dir="ltr" role="img" aria-label="גרף תרחישי תחזית מול תקציב">
      <ResponsiveContainer><BarChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="name" tick={{ fontSize: 12 }} /><YAxis tickFormatter={axis} tick={{ fontSize: 12 }} domain={[0, "auto"]} /><Tooltip formatter={fmt} />
        <ReferenceLine y={budget / 100} stroke={COLORS.navy} strokeDasharray="5 4" label={{ value: "תקציב", fontSize: 12 }} />
        <Bar dataKey="value" name="תחזית עלות סופית" radius={[6, 6, 0, 0]}>{data.map((d) => <Cell key={d.name} fill={d.value > budget / 100 ? COLORS.bad : COLORS.ok} />)}</Bar></BarChart></ResponsiveContainer>
    </div>
  );
}

export function BudgetChart({ data }: { data: { name: string; budget: number; forecast: number }[] }) {
  return (
    <div className="h-64 w-full" dir="ltr" role="img" aria-label="גרף תקציב מול תחזית לפי פרויקט">
      <ResponsiveContainer><BarChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="name" tick={{ fontSize: 12 }} /><YAxis tickFormatter={axis} tick={{ fontSize: 12 }} /><Tooltip formatter={fmt} /><Legend />
        <Bar dataKey="budget" name="תקציב" fill={COLORS.muted} radius={[6, 6, 0, 0]} /><Bar dataKey="forecast" name="תחזית" fill={COLORS.brand} radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer>
    </div>
  );
}
