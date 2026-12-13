import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 60;
const MAX_BYTES = 10 * 1024 * 1024;
const OK_TYPES = ["image/png", "image/jpeg"];

/**
 * Server-side proxy to the Python floor-plan service. The service URL/key are server-only env vars
 * (never NEXT_PUBLIC_). The uploaded plan is untrusted data: only type/size are checked here and the
 * service decodes it as an image (no document text is ever interpreted).
 */
export async function POST(req: Request) {
  const url = process.env.FLOORPLAN_SERVICE_URL;
  const key = process.env.FLOORPLAN_API_KEY;
  if (!url || !key) return NextResponse.json({ error: "זיהוי חדרים אוטומטי אינו מוגדר בסביבה זו (חסר שירות זיהוי)." }, { status: 503 });

  let file: FormDataEntryValue | null;
  try { file = (await req.formData()).get("file"); } catch { return NextResponse.json({ error: "בקשה לא תקינה" }, { status: 400 }); }
  if (!(file instanceof File)) return NextResponse.json({ error: "לא נשלח קובץ" }, { status: 400 });
  if (!OK_TYPES.includes(file.type)) return NextResponse.json({ error: "הזיהוי תומך בתמונות PNG או JPG בלבד (לא PDF)" }, { status: 415 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "הקובץ גדול מדי (עד 10MB)" }, { status: 413 });

  const fd = new FormData();
  fd.append("file", file, "plan");
  try {
    const r = await fetch(`${url.replace(/\/$/, "")}/detect`, { method: "POST", body: fd, headers: { "x-api-key": key }, signal: AbortSignal.timeout(50_000) });
    if (r.status === 422) return NextResponse.json({ error: "לא ניתן לקרוא את התמונה כתכנית" }, { status: 422 });
    if (!r.ok) return NextResponse.json({ error: "שירות הזיהוי נכשל, נסו שוב מאוחר יותר" }, { status: 502 });
    return NextResponse.json(await r.json());
  } catch {
    return NextResponse.json({ error: "שירות הזיהוי לא זמין או איטי (ייתכן שהוא מתעורר) — נסו שוב בעוד דקה" }, { status: 504 });
  }
}
