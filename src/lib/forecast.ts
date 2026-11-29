import { pct, type Agorot } from "./money";
import type { Assumptions, ChangeOrder } from "./schemas";

export type ScenarioId = "optimistic" | "expected" | "high";
export const SCENARIO_LABEL: Record<ScenarioId, string> = { optimistic: "אופטימי", expected: "צפוי", high: "עלות גבוהה" };

export const DEFAULT_ASSUMPTIONS: Record<ScenarioId, Assumptions> = {
  optimistic: { contingencyPct: 0.03, priceDriftPct: 0, allowanceFactor: 0.5, unclearFactor: 0.5 },
  expected: { contingencyPct: 0.05, priceDriftPct: 0, allowanceFactor: 1, unclearFactor: 0.5 },
  high: { contingencyPct: 0.12, priceDriftPct: 0.03, allowanceFactor: 1.5, unclearFactor: 0.5 },
};

export type ForecastInput = {
  budget: Agorot; quoteTotalInclVat: Agorot;
  /** Base missing/unclear-work allowance (incl. VAT) at factor 1. */
  baseAllowanceInclVat: Agorot;
  changeOrders: ChangeOrder[];
  paid: Agorot;
};

export type ForecastResult = {
  budget: Agorot; quoteTotal: Agorot; allowance: Agorot; priceDrift: Agorot; contingency: Agorot; approvedChangeOrders: Agorot;
  forecastFinal: Agorot; remaining: Agorot; overrun: Agorot; paid: Agorot; outstanding: Agorot; status: "ok" | "warning" | "over";
  lines: { label: string; amount: Agorot; note: string }[];
};

/**
 * Deterministic forecast. Anti-double-counting rules:
 *  - Contingency applies to (quote + allowance + drift) only — NOT to approved change orders (already firm).
 *  - Payments made are part of the quote/change-orders and are NOT added again; they only reduce "outstanding".
 *  - Only APPROVED change orders count; pending/rejected are excluded.
 */
export function computeForecast(inp: ForecastInput, a: Assumptions): ForecastResult {
  const allowance = Math.round(inp.baseAllowanceInclVat * a.allowanceFactor);
  const approved = inp.changeOrders.filter((c) => c.status === "approved").reduce((s, c) => s + c.amountAgorot, 0);
  const drift = pct(inp.quoteTotalInclVat + allowance, a.priceDriftPct);
  const contingency = pct(inp.quoteTotalInclVat + allowance + drift, a.contingencyPct);
  const forecastFinal = inp.quoteTotalInclVat + allowance + drift + contingency + approved;
  const remaining = inp.budget - forecastFinal;
  const overrun = Math.max(0, -remaining);
  const status = overrun > 0 ? "over" : remaining < inp.budget * 0.05 ? "warning" : "ok";
  return {
    budget: inp.budget, quoteTotal: inp.quoteTotalInclVat, allowance, priceDrift: drift, contingency, approvedChangeOrders: approved,
    forecastFinal, remaining, overrun, paid: inp.paid, outstanding: Math.max(0, forecastFinal - inp.paid), status,
    lines: [
      { label: "סכום ההצעה שנבחרה (כולל מע״מ)", amount: inp.quoteTotalInclVat, note: "לאחר נרמול מע״מ" },
      { label: "הערכת עבודות חסרות / לא ברורות", amount: allowance, note: `מקדם ${a.allowanceFactor}×` },
      { label: "סטיית מחירים", amount: drift, note: `${(a.priceDriftPct * 100).toFixed(0)}%` },
      { label: "רזרבה לבלת״מ", amount: contingency, note: `${(a.contingencyPct * 100).toFixed(0)}% מההצעה והערכות — לא על שינויים מאושרים` },
      { label: "שינויים מאושרים (Change Orders)", amount: approved, note: "רק שינויים שאושרו" },
    ],
  };
}

export function computeScenarios(inp: ForecastInput, overrides: Partial<Record<ScenarioId, Assumptions>> = {}): Record<ScenarioId, ForecastResult> {
  return {
    optimistic: computeForecast(inp, overrides.optimistic ?? DEFAULT_ASSUMPTIONS.optimistic),
    expected: computeForecast(inp, overrides.expected ?? DEFAULT_ASSUMPTIONS.expected),
    high: computeForecast(inp, overrides.high ?? DEFAULT_ASSUMPTIONS.high),
  };
}

/** Optimistic/high scenarios are derived from the user-adjustable "expected" assumptions so every slider moves all three. */
export function scenariosFromExpected(e: Assumptions): Record<ScenarioId, Assumptions> {
  const cap = (n: number) => Math.min(0.5, n);
  return {
    optimistic: { ...e, contingencyPct: e.contingencyPct * 0.6, priceDriftPct: 0, allowanceFactor: e.allowanceFactor * 0.5 },
    expected: e,
    high: { ...e, contingencyPct: cap(e.contingencyPct * 2.4), priceDriftPct: cap(Math.max(e.priceDriftPct, 0.03)), allowanceFactor: Math.min(3, e.allowanceFactor * 1.5) },
  };
}
