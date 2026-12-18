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

/** Keep the stored rows intact while excluding sample offers from the connected account. */
export function projectsWithoutDemoQuotes(projects: Project[]): Project[] {
  return projects.map((project) => {
    const quotes = project.quotes.filter((quote) => quote.source !== "marketplace_demo");
    if (quotes.length === project.quotes.length) return project;
    const selectedQuoteId = quotes.some((quote) => quote.id === project.selectedQuoteId) ? project.selectedQuoteId : null;
    return { ...project, quotes, selectedQuoteId };
  });
}
