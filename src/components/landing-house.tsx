"use client";
import dynamic from "next/dynamic";
import { useMemo } from "react";
import { createDemoProperty } from "@/lib/demo-data";

const House3D = dynamic(() => import("./house-3d").then((m) => m.House3D), { ssr: false, loading: () => <div className="grid h-full place-items-center text-sm text-slate-500">טוען הדמיה…</div> });

/** Landing-page hero: the demo apartment as a slowly rotating 3D model (illustration, not a measurement). */
export function LandingHouse() {
  const p = useMemo(() => createDemoProperty(), []);
  return (
    <div className="glass relative h-[380px] overflow-hidden rounded-3xl border border-slate-200 shadow-card sm:h-[460px]">
      <House3D rooms={p.rooms} plan={p.plan} selectedIds={[]} onSelect={() => undefined} showcase />
      <span className="absolute start-3 top-3 rounded-full bg-warning-50 px-3 py-1 text-xs font-semibold text-warning-ink">הדמיה · הדגמה</span>
    </div>
  );
}
