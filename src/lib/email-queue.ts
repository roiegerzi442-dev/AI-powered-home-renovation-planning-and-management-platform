import { EMAILED_KINDS, renderNotificationEmail, type NotificationLike } from "./notification-text";

export type QueuedNotification = NotificationLike & { id: string; user_id: string };
export type QueueDeps = {
  fetchUnsent: (kinds: readonly string[], limit: number) => Promise<QueuedNotification[]>;
  /** Atomically marks the row as handled; false when someone else already did (so concurrent runs never double-send). */
  claim: (id: string) => Promise<boolean>;
  release: (id: string) => Promise<void>;
  recipient: (userId: string) => Promise<{ email: string | null; optedIn: boolean }>;
  send: (to: string, mail: { subject: string; text: string; html: string }) => Promise<void>;
};
export type QueueResult = { sent: number; skipped: number; failed: number };

/** Sends each unsent notification at most once. Opted-out users and users without an email are marked handled and skipped; failures are released for retry. */
export async function processNotifications(deps: QueueDeps, appUrl: string, limit = 50): Promise<QueueResult> {
  const out: QueueResult = { sent: 0, skipped: 0, failed: 0 };
  for (const n of await deps.fetchUnsent(EMAILED_KINDS, limit)) {
    if (!(await deps.claim(n.id))) continue;
    try {
      const r = await deps.recipient(n.user_id);
      if (!r.optedIn || !r.email) { out.skipped++; continue; }
      await deps.send(r.email, renderNotificationEmail(n, appUrl));
      out.sent++;
    } catch {
      await deps.release(n.id).catch(() => undefined);
      out.failed++;
    }
  }
  return out;
}
