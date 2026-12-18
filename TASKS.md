# TASKS
✅ done · 🟡 partial · ⬜ not started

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
## Phase 3 — Live AI: 🟡 3D view of rooms (three.js, demo illustration); automatic room detection from plan images (OpenCV service `services/floorplan` + `/api/floorplan/detect`, candidates only, needs deploy + env vars; separates spaces joined by openings and flags hallways as "מסדרון" candidates); all other AI features still simulated Design: dark/light theme (CSS-variable tokens, toggle in header, saved in localStorage), 3D home hero on dashboard and landing.
## Phase 4 — Contractor marketplace: 🟡 רשומים בקוד פרופיל עסקי, בקשות, הצעות, הודעות, התראות ואימות אדמין. חסרות בדיקות מקצה לקצה עם שלושת התפקידים.
## Phase 5 — Advanced: 🟡 תחזית, שינויים, ניהול אבני דרך והזנת חשבוניות ידנית. חסרים עוזר, חילוץ חשבוניות אוטומטי וצבירת נתוני עסקאות.
- ריהוט, דלתות וחלונות בהדמיית ה-3D (הדגמה, נגזר מהגיאומטריה וסוג החדר; src/lib/furnish.ts)
- 🟡 מחירון עבודות ארצי (404 פריטים) ומדריך בעלי מקצוע (8,226 רשומות) ב-Supabase: מיגרציות 0007 (סכמה+RLS לקריאה בלבד), 0008 (מחירון), 0009_* (בעלי מקצוע, 5 קבצים); נוצרו מ-RenovAI-National.xlsx ע״י `scripts/build-catalog-seed.py`. האתר (מצב מחובר): מאגר מחירים אמיתי, הוספת פריט מהמחירון לכתב כמויות (מע״מ מופחת, ללא מחיר ≠ אפס), עמוד /professionals. כל הנתונים לא מאומתים ומסומנים כך. בחשבון המחובר המחירון נטען באתר, ומתמחר סעיפים תואמים באשף ובמחשבון. הערכות דמו לפריטים אחרים מסומנות.
