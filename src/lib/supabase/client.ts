import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null | undefined;

/** Browser client using the PUBLISHABLE key only (safe to expose; access is enforced by RLS). Returns null when not configured → demo mode. */
export function getSupabase(): SupabaseClient | null {
  if (client !== undefined) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  client = url && key ? createClient(url, key) : null;
  return client;
}
export const authConfigured = (): boolean => !!(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

const MAP: [RegExp, string][] = [
  [/invalid login credentials/i, "אימייל או סיסמה שגויים"], [/already registered|already been registered/i, "כתובת האימייל כבר רשומה"],
  [/email not confirmed/i, "יש לאשר את כתובת האימייל (בדקו את תיבת הדואר)"], [/rate limit|too many/i, "יותר מדי ניסיונות, נסו שוב בעוד כמה דקות"],
  [/password/i, "הסיסמה אינה עומדת בדרישות"],
];
export const hebrewAuthError = (m: string): string => MAP.find(([re]) => re.test(m))?.[1] ?? "אירעה שגיאה. נסו שוב.";
