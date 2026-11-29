# Implementation Plan

Repository started empty (README only). Branch: `claude/funny-thompson-odgfpa`.

## Approach
Phase 1 first: a complete, working, credential-free demo of the primary renovation journey
(property → floor plan → room → wizard → BOQ → quotes → comparison → forecast), on top of a
tested deterministic domain core. Later phases build on the same interfaces.

## Layers
1. **Domain core** (`src/lib`): money, geometry, BOQ generator, quote normalisation/comparison, forecast engine, invoice reconciliation, cost calculator, price table, authz policy helpers.
2. **Data**: Zod schemas → `DataRepository` interface → `DemoRepository` (localStorage) now, Supabase later.
3. **AI**: `AIProvider` interface → `DemoAIProvider` (simulated, labelled). Anthropic provider in Phase 3, server-only, Zod-validated.
4. **UI**: Hebrew RTL, right-hand sidebar, SVG floor plan editor, wizard, comparison tables, Recharts.
5. **Quality**: Vitest (unit + repository integration), Playwright (primary journey), GitHub Actions CI.

## Phases
See `TASKS.md` for status. Phase 1 = demo (this branch). Phases 2–5 = Supabase, live AI, marketplace, advanced.

## Decisions
- Tailwind v3 + hand-written shadcn-style primitives (cva + tailwind-merge) for stability.
- PDF export via print stylesheet (browser renders Hebrew correctly); no heavy PDF lib.
- Demo VAT 18% configurable; all demo prices illustrative.
