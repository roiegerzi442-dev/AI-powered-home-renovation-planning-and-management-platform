# RenovAI — משפצים חכם. משלמים נכון.

פלטפורמת PropTech ישראלית לתכנון, תמחור והשוואת שיפוצים עם פרופיל דיגיטלי קבוע לנכס. ממשק בעברית (RTL) מלא.

> **סטטוס:** Phase 1 (דמו מלא, ללא אישורי גישה) הושלם. Supabase / AI חי / שוק קבלנים הם שלבים עתידיים — ראו `TASKS.md`.
> במצב הדגמה: נתונים בדיוניים, מחירים **להמחשה בלבד**, ו-AI **מדומה** (מסומן ככזה בכל מסך).

## הרצה מקומית
דרישות: Node.js ≥ 20.9 (מומלץ 22, ראו `.nvmrc`).
```bash
npm ci
npm run dev        # http://localhost:3000 — מצב הדגמה, ללא משתני סביבה
```
כניסה: לחצו "התנסו במערכת". הנתונים נשמרים ב-localStorage בלבד; "איפוס הדגמה" מחזיר למצב התחלתי.

## בדיקות
```bash
npm run lint && npm run typecheck
npm test                                  # Vitest: יחידה + אינטגרציה של שכבת הנתונים/הרשאות
PW_CHROMIUM_PATH=/path/to/chromium npm run e2e   # Playwright (בונה ומריץ על פורט 3100); בלי המשתנה Playwright ישתמש בדפדפן המותקן שלו (npx playwright install chromium)
```

## משתני סביבה (`.env.example`)
כולם אופציונליים בדמו. `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (שרת בלבד!), `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` (שרת בלבד). **לעולם לא לעשות commit לערכים אמיתיים.**

## Supabase (שלב 2 — טיוטה, לא מאומתת)
`supabase/migrations/0001_schema.sql` מכיל סכמה מלאה (33 טבלאות) + RLS ראשוני. **לא הורץ מול מופע Supabase חי** ויש בו TODO (מדיניות קבלנים/אדמין, Storage, seed). להרצה: `supabase link` ואז `supabase db push` בסביבת פיתוח בלבד ובדיקה ידנית של המדיניות. אין עדיין `SupabaseRepository` — ה-UI תלוי ב-`DataRepository`.

## ללא AI חיצוני
בכוונה אין שימוש ב-API של בינה מלאכותית. במקומו: קריאת טקסט מ-PDF/תמונה **בדפדפן** (pdf.js + Tesseract.js), פענוח כללים להצעות וחשבוניות (תמיד כמועמד לבדיקה), רשימת סימון ידנית למצב קיים, ועוזר פרויקט מבוסס כללים. אם יתווסף AI בעתיד: שרת בלבד, אימות פלט, הגבלת קצב ואישור משתמש. ראו `OPERATIONS.md` לתפעול.

## ארכיטקטורה
ראו `CLAUDE.md` ו-`IMPLEMENTATION_PLAN.md`. ליבה דטרמיניסטית ב-`src/lib` (כסף באגורות, גאומטריה, כתב כמויות, הצעות, תחזית, חשבוניות, מחשבון).

## GitHub ו-Vercel
CI (`.github/workflows/ci.yml`): התקנה, ESLint, TypeScript, בדיקות יחידה, build. פריסה: ייבוא הריפו ב-Vercel (Framework: Next.js, `vercel.json` כלול); הדמו פועל ללא משתנים. לא בוצעה פריסה כלשהי.

## מגבלות ידועות
ראו `TASKS.md`: אין אימות אמיתי, אין פענוח תכנית/תמונה/PDF חי, אין שוק קבלנים/הודעות, PDF דרך הדפסת דפדפן, RLS לא נבדק מול Postgres, אין בדיקות a11y אוטומטיות.
