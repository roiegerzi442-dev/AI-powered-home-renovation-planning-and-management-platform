import { compareQuotes } from "./quotes";
import { computeScenarios, scenariosFromExpected, type ForecastInput } from "./forecast";
import { sum } from "./money";
import type { Project, Quote } from "./schemas";

/** Forecast inputs for a given quote within a project (single place so UI + dashboard agree). */
export function forecastInputFor(project: Project, quote: Quote): ForecastInput {
  const c = compareQuotes([quote], project.boq, { unclearFactor: project.assumptions.unclearFactor });
  return { budget: project.budgetAgorot, quoteTotalInclVat: c.normalized[quote.id].inclVat, baseAllowanceInclVat: c.analyses[quote.id].allowanceInclVat, changeOrders: project.changeOrders, paid: sum(project.payments.map((p) => p.amountAgorot)) };
}
export const scenariosFor = (project: Project, quote: Quote) => computeScenarios(forecastInputFor(project, quote), scenariosFromExpected(project.assumptions));
export const selectedQuote = (p: Project) => p.quotes.find((q) => q.id === p.selectedQuoteId) ?? null;
