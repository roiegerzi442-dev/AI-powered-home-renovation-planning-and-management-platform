import { WORK_LABEL, type Project, type Property, type WorkCategory } from "./schemas";
import { formatILS, sum } from "./money";

/** Status a project should have after the owner picks (or clears) a quote. Never moves a finished project back. */
export function statusAfterSelection(status: Project["status"], selectedQuoteId: string | null): Project["status"] {
  if (status === "done" || status === "draft") return status;
  if (selectedQuoteId) return "active";
  return status === "active" ? "quotes" : status;
}

export type HistoryEntry = Property["history"][number];

/**
 * The property's renovation history: manual entries plus every COMPLETED project on that property, newest first.
 * Derived (not stored twice), so it can never drift from the projects themselves.
 */
export function renovationHistory(property: Property, projects: Project[]): HistoryEntry[] {
  const fromProjects = projects.filter((p) => p.propertyId === property.id && p.status === "done").map((p): HistoryEntry => {
    const quote = p.quotes.find((q) => q.id === p.selectedQuoteId);
    const paid = sum(p.payments.map((x) => x.amountAgorot));
    const scope = p.scope.map((c) => WORK_LABEL[c as WorkCategory] ?? c).join(", ");
    const parts = [scope && `עבודות: ${scope}`, quote && `קבלן: ${quote.contractorName}`, paid > 0 && `שולם: ${formatILS(paid)}`].filter(Boolean);
    return { date: (p.completedAt ?? p.endDate ?? p.createdAt).slice(0, 10), title: p.name, description: parts.join(" · ") };
  });
  return [...property.history, ...fromProjects].sort((a, b) => b.date.localeCompare(a.date));
}

export type RatingSummary = { count: number; average: number | null };
export function ratingSummary(reviews: { rating: number }[]): RatingSummary {
  const valid = reviews.filter((r) => Number.isInteger(r.rating) && r.rating >= 1 && r.rating <= 5);
  return { count: valid.length, average: valid.length ? Math.round((valid.reduce((s, r) => s + r.rating, 0) / valid.length) * 10) / 10 : null };
}
