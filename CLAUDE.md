# RenovAI — Permanent Project Instructions

Hebrew/RTL AI-assisted renovation planning SaaS (Israel). Slogan: "משפצים חכם. משלמים נכון."

## Architecture
- Next.js App Router, React, TypeScript strict, Tailwind v3, Recharts, RHF + Zod.
- `src/lib/*` — **pure, deterministic domain logic** (money, geometry, BOQ, quotes, forecast, invoices, calculator). No React, no I/O. Fully unit-tested. All arithmetic lives here; AI never does arithmetic.
- `src/lib/schemas.ts` — Zod schemas = single source of truth for types, shared by UI and server.
- `src/lib/repository/` — `DataRepository` interface. `DemoRepository` (localStorage) is implemented. Supabase repository is Phase 2 (not implemented); UI depends only on the interface/store.
- **No live AI.** Decision: no external AI API for now. Free layer instead: `src/lib/extract/` (pdf.js + Tesseract.js OCR run in the browser; deterministic Hebrew quote/invoice parser), `src/lib/condition.ts` (manual existing-condition checklist), `src/lib/assistant.ts` (rule-based Q&A). `src/lib/ai/` is legacy. If AI is added later it must be server-side only, Zod-validated, rate-limited, and produce candidates the user approves.
- `src/components/` — UI. `src/app/` — routes (`(marketing)`, `(auth)`, `(app)` groups).
- `supabase/migrations/` — SQL schema + RLS (Phase 2; not yet verified against a live database).

## Business rules (never violate)
1. Money = integer agorot. Never floats for money. Format with `formatILS`. VAT rate is configurable (default 18%).
2. AI-extracted measurements are *candidates* until the user verifies them. Never invent dimensions.
3. A renovation project stores a **measurement snapshot**; later property edits must not change historical projects.
4. Missing quote items are **never** treated as zero cost — they are flagged and given an allowance from the BOQ.
5. Plumbing/electrical quantities are lump-sum/low-confidence until the user confirms. Don't fabricate exact quantities.
6. Material waste allowance applies to materials only, never labor.
7. Don't recommend a contractor just because it is cheapest. Contractor payments must never influence price comparisons.
8. Demo prices are *illustrative*, labelled as such everywhere, never presented as verified market data.
9. Never claim a feature works if it is simulated: label "הדגמה"/"סימולציה".
10. No secrets in Git. No privileged DB key in browser code.

## Conventions
- All UI text Hebrew, RTL. Use logical Tailwind utilities (`ms-`, `me-`, `ps-`, `pe-`, `text-start`).
- Metric units; geometry stored as normalized (0–1) coordinates + plan real-world size in meters.
- Small commits; run `npm run lint && npm run typecheck && npm test` before each milestone commit; update TASKS.md.
