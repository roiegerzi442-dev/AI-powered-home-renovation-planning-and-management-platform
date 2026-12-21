import { NextResponse } from "next/server";

// Liveness probe for uptime monitors. Deliberately returns no secrets, versions or user data.
export const dynamic = "force-dynamic";
export function GET() {
  return NextResponse.json({ status: "ok", time: new Date().toISOString(), authConfigured: !!(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) }, { headers: { "Cache-Control": "no-store" } });
}
