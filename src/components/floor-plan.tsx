"use client";
import { useCallback, useMemo, useRef, useState } from "react";
import { Maximize2, Minus, Plus } from "lucide-react";
import type { Room } from "@/lib/schemas";
import { centroid, fromMeters, toMeters, type Pt } from "@/lib/geometry";
import { Button } from "./ui";

const FILL: Record<string, string> = Object.fromEntries(["living", "kitchen", "bedroom", "office", "bathroom", "toilet", "hallway", "balcony", "other"].map((t) => [t, `var(--rf-${t})`]));

type Props = {
  rooms: Room[]; plan: { widthM: number; heightM: number };
  selectedIds: string[]; onSelect: (ids: string[]) => void; multi?: boolean;
  editable?: boolean; onPolygonChange?: (roomId: string, poly: Pt[]) => void; backgroundUrl?: string | null; className?: string;
};

const SNAP = 0.05;
const snap = (v: number) => Math.round(v / SNAP) * SNAP;

/** Interactive SVG floor plan: zoom/pan, selection, labels, dimensions, vertex editing. Coordinates stored normalized; rendered in meters. */
export function FloorPlan({ rooms, plan, selectedIds, onSelect, multi = false, editable = false, onPolygonChange, backgroundUrl, className }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [view, setView] = useState({ k: 1, x: 0, y: 0 });
  const [hover, setHover] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ roomId: string; idx: number; poly: Pt[] } | null>(null);
  const pan = useRef<{ sx: number; sy: number; ox: number; oy: number; moved: boolean } | null>(null);
  const PAD = 0.6;
  const vb = `${-PAD} ${-PAD} ${plan.widthM + PAD * 2} ${plan.heightM + PAD * 2}`;

  const toSvg = useCallback((cx: number, cy: number): Pt => {
    const svg = svgRef.current!; const pt = svg.createSVGPoint(); pt.x = cx; pt.y = cy;
    const p = pt.matrixTransform(svg.getScreenCTM()!.inverse());
    return { x: (p.x - view.x) / view.k, y: (p.y - view.y) / view.k };
  }, [view]);

  const zoom = (f: number) => setView((v) => { const k = Math.min(6, Math.max(0.6, v.k * f)); const cx = plan.widthM / 2, cy = plan.heightM / 2; return { k, x: cx - (cx - v.x) * (k / v.k), y: cy - (cy - v.y) * (k / v.k) }; });

  const select = (id: string, additive: boolean) => {
    if (multi || additive) onSelect(selectedIds.includes(id) ? selectedIds.filter((x) => x !== id) : [...selectedIds, id]);
    else onSelect([id]);
  };

  const polys = useMemo(() => rooms.map((r) => ({ r, m: toMeters(drag?.roomId === r.id ? drag.poly : r.polygon, plan.widthM, plan.heightM) })), [rooms, plan, drag]);
  const editing = editable && selectedIds.length === 1 ? polys.find((p) => p.r.id === selectedIds[0]) : undefined;

  return (
    <div className={className}>
      <div className="no-print mb-2 flex items-center gap-1">
        <Button size="sm" variant="secondary" aria-label="הגדלה" onClick={() => zoom(1.25)}><Plus className="h-4 w-4" /></Button>
        <Button size="sm" variant="secondary" aria-label="הקטנה" onClick={() => zoom(0.8)}><Minus className="h-4 w-4" /></Button>
        <Button size="sm" variant="secondary" aria-label="איפוס תצוגה" onClick={() => setView({ k: 1, x: 0, y: 0 })}><Maximize2 className="h-4 w-4" /></Button>
        <span className="ms-2 text-xs text-slate-500">גלגלת/גרירה לזום ותזוזה{editable ? " · גררו נקודות לעריכת הצורה" : ""}</span>
      </div>
      <svg
        ref={svgRef} viewBox={vb} role="group" aria-label="תכנית קומה אינטראקטיבית" data-testid="floor-plan"
        className="w-full touch-none select-none rounded-2xl border border-slate-200 bg-surface"
        onWheel={(e) => { zoom(e.deltaY < 0 ? 1.1 : 0.9); }}
        onPointerDown={(e) => { if ((e.target as Element).closest("[data-room]") || (e.target as Element).closest("[data-handle]")) return; pan.current = { sx: e.clientX, sy: e.clientY, ox: view.x, oy: view.y, moved: false }; (e.currentTarget as Element).setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => {
          if (drag) { const p = toSvg(e.clientX, e.clientY); const np = fromMeters([{ x: snap(Math.min(plan.widthM, Math.max(0, p.x))), y: snap(Math.min(plan.heightM, Math.max(0, p.y))) }], plan.widthM, plan.heightM)[0]; setDrag({ ...drag, poly: drag.poly.map((q, i) => (i === drag.idx ? np : q)) }); return; }
          if (pan.current) { const svg = svgRef.current!; const r = svg.getBoundingClientRect(); const s = (plan.widthM + PAD * 2) / r.width; pan.current.moved = true; setView((v) => ({ ...v, x: pan.current!.ox + (e.clientX - pan.current!.sx) * s, y: pan.current!.oy + (e.clientY - pan.current!.sy) * s })); }
        }}
        onPointerUp={() => { if (drag) { onPolygonChange?.(drag.roomId, drag.poly); setDrag(null); } if (pan.current && !pan.current.moved) onSelect([]); pan.current = null; }}
      >
        <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
          <rect x={0} y={0} width={plan.widthM} height={plan.heightM} fill="var(--plan-bg)" stroke="var(--plan-line)" strokeWidth={0.03} strokeDasharray="0.15 0.1" />
          {backgroundUrl && <image href={backgroundUrl} x={0} y={0} width={plan.widthM} height={plan.heightM} opacity={0.4} preserveAspectRatio="none" />}
          {polys.map(({ r, m }) => {
            const sel = selectedIds.includes(r.id), hov = hover === r.id, c = centroid(m);
            return (
              <g key={r.id} data-room={r.id} data-testid={`room-${r.id}`} role="button" tabIndex={0} aria-pressed={sel} aria-label={`${r.name}, ${r.areaSqm} מ"ר`} className="cursor-pointer outline-none"
                onClick={(e) => select(r.id, e.shiftKey || e.metaKey || e.ctrlKey)} onPointerEnter={() => setHover(r.id)} onPointerLeave={() => setHover(null)}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); select(r.id, e.shiftKey); } }}>
                <polygon points={m.map((p) => `${p.x},${p.y}`).join(" ")} fill={sel ? "var(--rf-selected)" : FILL[r.type] ?? FILL.other} fillOpacity={hov && !sel ? 0.8 : 1} stroke={sel ? "rgb(var(--brand))" : "var(--plan-wall)"} strokeWidth={sel ? 0.09 : 0.05} strokeLinejoin="round" />
                <text x={c.x} y={c.y - 0.05} textAnchor="middle" fontSize={0.33} fontWeight={700} fill="var(--plan-text)" style={{ pointerEvents: "none" }}>{r.name}</text>
                <text x={c.x} y={c.y + 0.33} textAnchor="middle" fontSize={0.27} fill="var(--plan-text-2)" style={{ pointerEvents: "none" }}>{r.areaSqm} מ״ר</text>
                {r.verification !== "verified" && <text x={c.x} y={c.y + 0.68} textAnchor="middle" fontSize={0.22} fill="rgb(var(--warning))" style={{ pointerEvents: "none" }}>טרם אומת</text>}
                {sel && m.map((p, i) => {
                  const n = m[(i + 1) % m.length]; const len = Math.hypot(n.x - p.x, n.y - p.y); if (len < 0.9) return null;
                  const mx = (p.x + n.x) / 2, my = (p.y + n.y) / 2, dx = mx - c.x, dy = my - c.y, d = Math.hypot(dx, dy) || 1;
                  return <text key={i} x={mx + (dx / d) * 0.3} y={my + (dy / d) * 0.3 + 0.08} textAnchor="middle" fontSize={0.24} fill="rgb(var(--brand-700))" fontWeight={700} stroke="rgb(var(--surface))" strokeWidth={0.07} paintOrder="stroke" style={{ pointerEvents: "none" }}>{len.toFixed(2)} מ׳</text>;
                })}
                </g>
            );
          })}
          {editing && (drag?.roomId === editing.r.id ? toMeters(drag.poly, plan.widthM, plan.heightM) : editing.m).map((p, i) => (
            <circle key={i} data-handle cx={p.x} cy={p.y} r={0.16} fill="rgb(var(--brand))" stroke="rgb(var(--surface))" strokeWidth={0.05} className="cursor-grab" data-testid={`handle-${i}`}
              onPointerDown={(e) => { e.stopPropagation(); (e.currentTarget as Element).setPointerCapture(e.pointerId); setDrag({ roomId: editing.r.id, idx: i, poly: editing.r.polygon }); }} />
          ))}
        </g>
      </svg>
    </div>
  );
}
