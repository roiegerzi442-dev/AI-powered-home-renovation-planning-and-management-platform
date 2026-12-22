/** One place that words notifications (in-app list AND emails). Emails deliberately carry NO user-written content (no message text, names or amounts). */
export type NotificationLike = { kind: string; payload: Record<string, string> | null };

export function describeNotification(n: NotificationLike): { text: string; path: string } {
  const p = Object.fromEntries(Object.entries(n.payload ?? {}).map(([k, v]) => [k, encodeURIComponent(String(v))])) as Record<string, string>;
  switch (n.kind) {
    case "quote_received": return { text: "התקבלה הצעת מחיר חדשה לפרויקט שלך", path: `/projects/${p.project_id}/quotes` };
    case "message": return { text: "הודעה חדשה", path: `/messages?project=${p.project_id}&contractor=${p.contractor_id}` };
    case "new_request": return { text: "בקשת שיפוץ חדשה שמתאימה לך", path: `/contractor/requests/${p.request_id}` };
    case "quote_accepted": return { text: "הצעת המחיר שלך אושרה על ידי בעל הנכס", path: "/contractor/projects" };
    case "project_completed": return { text: "בעל הנכס סימן פרויקט כהושלם", path: "/contractor/projects" };
    case "review_received": return { text: "קיבלת ביקורת חדשה על פרויקט שהושלם", path: "/contractor/profile" };
    default: return { text: "התראה חדשה", path: "/dashboard" };
  }
}

/** Kinds that are emailed. Everything else stays in-app only. */
export const EMAILED_KINDS = ["quote_received", "message", "new_request", "quote_accepted", "project_completed", "review_received"] as const;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function renderNotificationEmail(n: NotificationLike, appUrl: string): { subject: string; text: string; html: string } {
  const base = appUrl.replace(/\/$/, "");
  const { text: line, path } = describeNotification(n);
  const link = `${base}${path}`, settings = `${base}/settings`;
  const subject = `RenovAI · ${line}`;
  const text = `${line}\n\nלצפייה: ${link}\n\nלהפסקת קבלת מיילים: ${settings}`;
  const html = `<div dir="rtl" style="font-family:Arial,sans-serif;font-size:16px;line-height:1.6;color:#111">
<p>${esc(line)}</p><p><a href="${esc(link)}" style="background:#f59e0b;color:#111;padding:10px 18px;border-radius:10px;text-decoration:none;font-weight:bold">לצפייה ב-RenovAI</a></p>
<p style="font-size:12px;color:#666">לא רוצים לקבל מיילים כאלה? אפשר לבטל בהגדרות: <a href="${esc(settings)}">${esc(settings)}</a></p></div>`;
  return { subject, text, html };
}
