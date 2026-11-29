"use client";
import { BadgeCheck, DoorOpen, Hammer, Pencil, TriangleAlert } from "lucide-react";
import { ROOM_TYPE_LABEL, type Property, type Room } from "@/lib/schemas";
import { formatNumber } from "@/lib/money";
import { openingAreaSqm } from "@/lib/geometry";
import { Badge, Card, LinkButton } from "./ui";

export function RoomPanel({ room, property, renovateHref }: { room: Room; property: Property; renovateHref?: string }) {
  const gross = room.perimeterM * room.ceilingHeightM, net = Math.max(0, gross - openingAreaSqm(room.openings));
  const row = (k: string, v: React.ReactNode) => <div className="flex justify-between gap-3 border-b border-slate-100 py-1.5 text-sm"><dt className="text-slate-500">{k}</dt><dd className="font-semibold">{v}</dd></div>;
  return (
    <Card data-testid="room-panel" className="space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div><h3 className="text-lg font-extrabold">{room.name}</h3><p className="text-xs text-slate-500">{ROOM_TYPE_LABEL[room.type]}</p></div>
        {room.verification === "verified" ? <Badge tone="success"><BadgeCheck className="h-3 w-3" aria-hidden /> מידות מאומתות</Badge> : <Badge tone="warning"><TriangleAlert className="h-3 w-3" aria-hidden /> טרם אומת</Badge>}
      </div>
      <dl>
        {row("שטח רצפה", <span data-testid="room-area">{formatNumber(room.areaSqm)} מ״ר</span>)}
        {row("אורך", `${formatNumber(room.lengthM)} מ׳`)}
        {row("רוחב", `${formatNumber(room.widthM)} מ׳`)}
        {row("גובה תקרה", `${formatNumber(room.ceilingHeightM)} מ׳`)}
        {row("היקף", `${formatNumber(room.perimeterM)} מ׳`)}
        {row("שטח קירות (ברוטו)", `${formatNumber(gross)} מ״ר`)}
        {row("שטח קירות (נטו)", `${formatNumber(net)} מ״ר`)}
      </dl>
      <div>
        <p className="mb-1 flex items-center gap-1 text-xs font-bold text-slate-500"><DoorOpen className="h-3.5 w-3.5" aria-hidden /> פתחים</p>
        {room.openings.length ? <ul className="space-y-0.5 text-sm">{room.openings.map((o) => <li key={o.id}>{o.kind === "door" ? "דלת" : "חלון"} {o.widthM}×{o.heightM} מ׳</li>)}</ul> : <p className="text-sm text-slate-400">לא הוגדרו פתחים</p>}
      </div>
      <div><p className="mb-1 text-xs font-bold text-slate-500">תמונות קיימות</p><p className="text-sm text-slate-400">{room.photos.length ? `${room.photos.length} תמונות` : "אין תמונות"}</p></div>
      <div><p className="mb-1 text-xs font-bold text-slate-500">עבודות קודמות</p>{room.history.length ? <ul className="text-sm">{room.history.map((h) => <li key={h}>{h}</li>)}</ul> : <p className="text-sm text-slate-400">אין היסטוריה</p>}{room.infrastructureNotes && <p className="mt-1 text-xs text-slate-500">הערות תשתית: {room.infrastructureNotes}</p>}</div>
      <div className="flex flex-col gap-2 pt-1">
        <LinkButton href={renovateHref ?? `/projects/new?property=${property.id}&room=${room.id}`} size="lg" data-testid="renovate-room"><Hammer className="h-4 w-4" aria-hidden /> שפצו את החלל הזה</LinkButton>
        <LinkButton href={`/properties/${property.id}/rooms/${room.id}`} variant="secondary"><Pencil className="h-4 w-4" aria-hidden /> עריכת פרטי חדר</LinkButton>
      </div>
    </Card>
  );
}
