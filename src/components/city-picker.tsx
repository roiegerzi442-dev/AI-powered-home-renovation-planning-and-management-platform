"use client";
import { useState } from "react";
import { ALL_CITIES, CITY_REGIONS } from "@/lib/cities";

/** Multi-select of cities: search, one-click whole regions, removable chips. Pure UI; value = array of city names. */
export function CityPicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const [q, setQ] = useState("");
  const set = new Set(value);
  const toggle = (c: string) => onChange(set.has(c) ? value.filter((x) => x !== c) : [...value, c]);
  const addRegion = (r: string) => onChange([...new Set([...value, ...CITY_REGIONS[r]])]);
  const matches = q.trim() ? ALL_CITIES.filter((c) => c.includes(q.trim()) && !set.has(c)).slice(0, 8) : [];
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2" aria-label="הוספת אזור שלם">
        {Object.keys(CITY_REGIONS).map((r) => (
          <button key={r} type="button" onClick={() => addRegion(r)} className="rounded-full border border-slate-300 px-3 py-1 text-xs hover:bg-slate-100">+ כל אזור {r}</button>))}
        <button type="button" onClick={() => onChange(ALL_CITIES)} className="rounded-full border border-slate-300 px-3 py-1 text-xs hover:bg-slate-100">+ כל הארץ</button>
        {value.length > 0 && <button type="button" onClick={() => onChange([])} className="rounded-full px-3 py-1 text-xs text-red-500 hover:underline">ניקוי</button>}
      </div>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="חיפוש עיר…" className="w-full rounded-xl border border-slate-200 bg-transparent p-2 text-sm" />
      {matches.length > 0 && <div className="flex flex-wrap gap-1">{matches.map((c) => <button key={c} type="button" onClick={() => { toggle(c); setQ(""); }} className="rounded-lg border border-slate-200 px-2 py-1 text-sm hover:bg-slate-100">{c}</button>)}</div>}
      <div className="flex flex-wrap gap-1">{value.map((c) => <button key={c} type="button" onClick={() => toggle(c)} aria-label={`הסרת ${c}`} className="rounded-full bg-brand/15 px-2 py-0.5 text-xs">{c} ✕</button>)}</div>
      <p className="text-xs text-slate-500">נבחרו {value.length} ערים</p>
    </div>
  );
}
