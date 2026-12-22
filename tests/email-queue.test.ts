import { describe, expect, it } from "vitest";
import { processNotifications, type QueueDeps, type QueuedNotification } from "@/lib/email-queue";

const mk = (over: Partial<QueueDeps> = {}, rows: QueuedNotification[] = []) => {
  const claimed = new Set<string>(), sent: { to: string; subject: string; html: string }[] = [], released: string[] = [];
  const deps: QueueDeps = {
    fetchUnsent: async () => rows,
    claim: async (id) => { if (claimed.has(id)) return false; claimed.add(id); return true; },
    release: async (id) => { claimed.delete(id); released.push(id); },
    recipient: async (u) => ({ email: `${u}@x.test`, optedIn: true }),
    send: async (to, m) => { sent.push({ to, subject: m.subject, html: m.html }); },
    ...over,
  };
  return { deps, sent, released, claimed };
};
const rows: QueuedNotification[] = [
  { id: "1", user_id: "u1", kind: "message", payload: { project_id: "p", contractor_id: "c" } },
  { id: "2", user_id: "u2", kind: "quote_received", payload: { project_id: "p" } },
];

describe("email queue", () => {
  it("sends each notification once, generic content only", async () => {
    const t = mk({}, rows);
    expect(await processNotifications(t.deps, "https://app.test")).toEqual({ sent: 2, skipped: 0, failed: 0 });
    expect(t.sent.map((s) => s.to)).toEqual(["u1@x.test", "u2@x.test"]);
    expect(await processNotifications(t.deps, "https://app.test")).toEqual({ sent: 0, skipped: 0, failed: 0 }); // already claimed: a second run sends nothing
    expect(t.sent).toHaveLength(2);
  });
  it("skips opted-out users and users without an email, without retrying them", async () => {
    const t = mk({ recipient: async (u) => (u === "u1" ? { email: "a@x.test", optedIn: false } : { email: null, optedIn: true }) }, rows);
    expect(await processNotifications(t.deps, "https://app.test")).toEqual({ sent: 0, skipped: 2, failed: 0 });
    expect(t.sent).toHaveLength(0); expect(t.released).toHaveLength(0);
  });
  it("releases a notification for retry when sending fails", async () => {
    const t = mk({ send: async () => { throw new Error("smtp down"); } }, rows.slice(0, 1));
    expect(await processNotifications(t.deps, "https://app.test")).toEqual({ sent: 0, skipped: 0, failed: 1 });
    expect(t.released).toEqual(["1"]);
    expect(t.claimed.has("1")).toBe(false);
  });
});
