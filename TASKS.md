# TASKS
✅ done · 🟡 partial · ⬜ not started · "unverified" = written and unit-tested but never run against the live Supabase project by the author

## Phase 1 — Core demo (✅ on this branch)
- ✅ Tooling, CI workflow, Vercel config, docs
- ✅ Domain core + unit tests (money/VAT, geometry, BOQ, quotes, forecast, invoices, calculator, authz policy)
- ✅ Demo data (100 m² apartment, bathroom project, 3 quotes) + localStorage repository
- ✅ Landing, dashboard, properties CRUD, SVG floor plan (zoom/pan/select/vertex edit/calibration), room details
- ✅ 7-step wizard with persisted draft, photo upload (MIME/size validated), simulated AI analysis
- ✅ BOQ (edit/add/remove/reorder/confirm, print-to-PDF), quote comparison + pasted-text quote, forecast scenarios/sliders, calculator, price table
- 🟡 Cloud sync (Supabase, RLS): properties, rooms, projects, BOQ, quotes, change orders, payments. Plan files + project photos in private Storage buckets (SVG demo images stay local). מיגרציות 0002–0005.
- 🟡 Project management (milestones, change orders, manual invoice reconciliation, payments)
- ✅ Playwright primary journey

## Phase 2 — Supabase
- ✅ הזדהות ופרופילים, סנכרון נכסים ופרויקטים, אחסון פרטי של תכניות ותמונות פרויקט.
- 🟡 תהליכי שמירה מרובי טבלאות עדיין דורשים טיפול אטומי. חשבוניות מאושרות נשמרות בפעולה אטומית לאחר החלת 0010.
## Phase 3 — Live AI: 🟡 3D view of rooms (three.js, demo illustration); automatic room detection from plan images (OpenCV service `services/floorplan`; room names read from plan text via on-device OCR, Hebrew+English + `/api/floorplan/detect`, candidates only, needs deploy + env vars; separates spaces joined by openings and flags hallways as "מסדרון" candidates); all other AI features still simulated Design: dark/light theme (CSS-variable tokens, toggle in header, saved in localStorage), 3D home hero on dashboard and landing.
## Phase 4 — Contractor marketplace: ✅ נבדק ידנית על מסד חי (הגירות 0001–0010): פרופיל עסקי עם בחירת ערים, פרסום בקשה, התאמה, הודעות ואימות אדמין. בדיקות אוטומטיות מקצה לקצה עדיין חסרות.
## Phase 5 — Advanced: 🟡 תחזית, שינויים, ניהול אבני דרך והזנת חשבוניות ידנית. חילוץ חשבוניות אוטומטי (כללים, ללא AI): נוסף. העוזר (כללים) עונה גם על תשלומים, חשבוניות, שינויים ואבני דרך. צבירת נתוני עסקאות אנונימית (הסכמה מראש, 🟡 לא נבדק על מסד חי): מיגרציה 0011 + מתג בהגדרות + סטטיסטיקות במאגר המחירים.
- ריהוט, דלתות וחלונות בהדמיית ה-3D (הדגמה, נגזר מהגיאומטריה וסוג החדר; src/lib/furnish.ts)
- 🟡 מחירון עבודות ארצי (404 פריטים) ומדריך בעלי מקצוע (8,226 רשומות) ב-Supabase: מיגרציות 0007 (סכמה+RLS לקריאה בלבד), 0008 (מחירון), 0009_* (בעלי מקצוע, 5 קבצים); נוצרו מ-RenovAI-National.xlsx ע״י `scripts/build-catalog-seed.py`. האתר (מצב מחובר): מאגר מחירים אמיתי, הוספת פריט מהמחירון לכתב כמויות (מע״מ מופחת, ללא מחיר ≠ אפס), עמוד /professionals. כל הנתונים לא מאומתים ומסומנים כך. בחשבון המחובר המחירון נטען באתר, ומתמחר סעיפים תואמים באשף ובמחשבון. הערכות דמו לפריטים אחרים מסומנות.

---
## Launch gaps & no-AI layer (added after the merge)
## Working today
- ✅ Demo mode (no login): full journey, fictional data, simulated AI, illustrative prices
- ✅ Domain core + 47 unit tests; Playwright demo journey (3 tests)
- ✅ Auth (email/password), profile trigger, table grants (unverified: login error under investigation)
- 🟡 Cloud persistence (unverified end to end): properties, rooms, floor-plan files, projects, BOQ, quotes, change orders, payments, project photos (private Storage)
- ✅ Marketplace (manually verified on live Supabase): contractor profile with city picker, matching open requests, owner publishes request, messages, admin verification. Migrations 0001–0010 applied.

## Missing for real-world use
### A. Launch blockers (no AI needed)
- ⬜ Confirm live login/registration for owner, contractor, admin; fix whatever fails
- ⬜ Password reset; custom SMTP (Supabase built-in mail is rate-limited); re-enable Confirm email
- ⬜ Privacy policy + terms pages; consent records (user_consents) for photo/plan sharing and data use
- ⬜ Account deletion + data export (incl. Storage files)
- ⬜ Security: server-side rate limiting, security headers/CSP, content-based MIME checks, audit of RLS with two real accounts
- 🟡 Project lifecycle (migration 0012, unverified on the live DB; DB rules checked on a local PostgreSQL): owner selects a quote → status active + contractor notified; project completion → property renovation history (derived) + contractor notified + owner can review
- 🟡 Contractor side: accepted-projects page (read-only milestones), portfolio photos, private documents (admin can view), public profile with verified-only reviews (completed projects only); contractors can no longer self-set a quote to 'selected'
- 🟡 Email notifications (/api/notifications/send; needs RESEND_API_KEY etc., see .env.example + OPERATIONS.md); per-user opt-out in settings; emails carry no message text/amounts
- ✅ Images in messages (owner ↔ contractor, up to 4 per message, private bucket, thread-scoped access)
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
