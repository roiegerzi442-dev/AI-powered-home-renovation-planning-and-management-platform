# TASKS
✅ done · 🟡 partial · ⬜ not started

## Phase 1 — Core demo (✅ on this branch)
- ✅ Tooling, CI workflow, Vercel config, docs
- ✅ Domain core + unit tests (money/VAT, geometry, BOQ, quotes, forecast, invoices, calculator, authz policy)
- ✅ Demo data (100 m² apartment, bathroom project, 3 quotes) + localStorage repository
- ✅ Landing, dashboard, properties CRUD, SVG floor plan (zoom/pan/select/vertex edit/calibration), room details
- ✅ 7-step wizard with persisted draft, photo upload (MIME/size validated), simulated AI analysis
- ✅ BOQ (edit/add/remove/reorder/confirm, print-to-PDF), quote comparison + pasted-text quote, forecast scenarios/sliders, calculator, price table
- 🟡 Cloud sync (Supabase, RLS): properties, rooms, projects, BOQ, quotes, change orders, payments. Plan files + project photos in private Storage buckets (SVG demo images stay local). Needs migrations 0002–0005.
- 🟡 Project management (milestones, change orders, manual invoice reconciliation, payments)
- ✅ Playwright primary journey

## Phase 2 — Real backend: 🟡 SQL schema + RLS draft only (unverified); no auth, no SupabaseRepository, no storage
## Phase 3 — Live AI: 🟡 3D view of rooms (three.js, demo illustration); automatic room detection from plan images (OpenCV service `services/floorplan` + `/api/floorplan/detect`, candidates only, needs deploy + env vars; separates spaces joined by openings and flags hallways as "מסדרון" candidates); all other AI features still simulated Design: dark/light theme (CSS-variable tokens, toggle in header, saved in localStorage), 3D home hero on dashboard and landing.
## Phase 4 — Contractor marketplace: ⬜ (routes marked "בקרוב")
## Phase 5 — Advanced: 🟡 forecast/change orders in demo; assistant, invoice AI, market aggregation ⬜
- ריהוט, דלתות וחלונות בהדמיית ה-3D (הדגמה, נגזר מהגיאומטריה וסוג החדר; src/lib/furnish.ts)
- 🟡 מחירון עבודות ארצי (404 פריטים) ומדריך בעלי מקצוע (8,226 רשומות) ב-Supabase: מיגרציות 0007 (סכמה+RLS לקריאה בלבד), 0008 (מחירון), 0009_* (בעלי מקצוע, 5 קבצים); נוצרו מ-RenovAI-National.xlsx ע״י `scripts/build-catalog-seed.py`. האתר (מצב מחובר): מאגר מחירים אמיתי, הוספת פריט מהמחירון לכתב כמויות (מע״מ מופחת, ללא מחיר ≠ אפס), עמוד /professionals. כל הנתונים לא מאומתים ומסומנים כך. מצב הדגמה ממשיך להשתמש בנתוני הדמו. טרם הורץ מול Supabase חי.
