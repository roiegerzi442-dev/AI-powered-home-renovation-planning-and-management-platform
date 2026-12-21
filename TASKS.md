# TASKS
✅ done · 🟡 partial · ⬜ not started · "unverified" = written and unit-tested but never run against the live Supabase project by the author

## Working today
- ✅ Demo mode (no login): full journey, fictional data, simulated AI, illustrative prices
- ✅ Domain core + 47 unit tests; Playwright demo journey (3 tests)
- ✅ Auth (email/password), profile trigger, table grants (unverified: login error under investigation)
- 🟡 Cloud persistence (unverified end to end): properties, rooms, floor-plan files, projects, BOQ, quotes, change orders, payments, project photos (private Storage)
- 🟡 Marketplace (unverified): contractor profile, matching open requests, quote builder, owner publishes request, messages, notifications, admin verification. Migrations 0001–0006.

## Missing for real-world use
### A. Launch blockers (no AI needed)
- ⬜ Confirm live login/registration for owner, contractor, admin; fix whatever fails
- ⬜ Password reset; custom SMTP (Supabase built-in mail is rate-limited); re-enable Confirm email
- ⬜ Privacy policy + terms pages; consent records (user_consents) for photo/plan sharing and data use
- ⬜ Account deletion + data export (incl. Storage files)
- ⬜ Security: server-side rate limiting, security headers/CSP, content-based MIME checks, audit of RLS with two real accounts
- ⬜ Project lifecycle: owner accepts a quote → contractor notified; project completion → saved to property renovation history
- ⬜ Contractor side: accepted projects, milestones, portfolio photos, optional documents; verified-only reviews
- ⬜ Email notifications (quote received, message)
- ⬜ Cloud e2e tests against a separate Supabase test project

### B. Free (no-AI) document & assistance layer — decision: no external AI API for now
- ✅ On-device PDF text (pdf.js, verified in e2e) and OCR (Tesseract.js Hebrew+English; not exercised in CI: needs CDN language data)
- ✅ Deterministic Hebrew quote/invoice parser with warnings + unit tests; always a candidate the user reviews
- ✅ Existing-condition checklist (replaces simulated photo AI); rule-based project assistant
- ⬜ Floor-plan auto-detection (would need a GPU model server or an AI API) — manual drawing only
- ⬜ If AI is added later: server-side only, Zod-validated, rate-limited, user-approved candidates

### C. Product/ops
- ⬜ Real (verified) market price data; consented anonymised aggregation
- ✅ /api/health, security headers, error pages, OPERATIONS.md, CI audit step
- ⬜ Real PDF export; Google sign-in; custom domain; uptime monitor + backups (see OPERATIONS.md); accessibility + mobile QA
