import Link from "next/link";
import { BarChart3, Building2, Calculator, CheckCircle2, FileSearch, Hammer, Map, ReceiptText, ShieldCheck, Sparkles, TrendingUp } from "lucide-react";
import { LinkButton } from "@/components/ui";
import { PRICING_PLANS } from "@/lib/pricing";
import { JourneyDemo } from "@/components/journey-demo";
import { LandingHouse } from "@/components/landing-house";
import { ThemeToggle } from "@/components/theme-toggle";

const FAQ = [
  ["האם המחירים באתר אמיתיים?", "בחשבון מחובר זמין מחירון עבודות ארצי, המבוסס על הערכות ומחירונים פומביים ללא אימות עצמאי. במצב הדגמה מוצגים מחירים לדוגמה."],
  ["האם המערכת משתמשת בבינה מלאכותית לניתוח תמונות או מסמכים?", "לא, כרגע אין שימוש בבינה מלאכותית חיצונית. קריאת הצעות וחשבוניות (PDF ותמונה) נעשית במכשיר שלכם בטכנולוגיית זיהוי טקסט, וזיהוי חדרים בתכניות PNG או JPG נעשה בראייה ממוחשבת ומחזיר מועמדים בלבד. תיעוד מצב הקיים הוא רשימת סימון ידנית שאינה מאבחנת ליקויים נסתרים, וכל נתון חייב אישור שלכם לפני שהוא נכנס לחישוב."],
  ["מה קורה למידות החדרים?", "מידות שחולצו או נערכו נחשבות מועמדות עד שתאשרו אותן. בכל פרויקט נשמר צילום מצב של המידות כך ששינויים עתידיים לא ישנו חישובים קיימים."],
  ["האם הכתובת והתכנית שלי נחשפות לקבלנים?", "לא. לפני שליחת בקשה תראו בדיוק מה ישותף. כתובת מדויקת ותכנית מלאה לא משותפות ללא אישורכם."],
  ["האם יש תשלום באתר?", "גביית תשלום חי אינה חלק מגרסת ה-MVP. התמחור המוצג הוא הנחת עבודה שטרם אומתה."],
];

export default function Landing() {
  return (
    <div className="bg-canvas text-ink">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-canvas/75 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center gap-4 px-4 py-3">
          <Link href="/" className="flex items-center gap-2 text-xl font-extrabold"><span className="grid h-9 w-9 place-items-center rounded-xl bg-brand text-on-brand"><BarChart3 className="h-5 w-5" /></span>RenovAI</Link>
          <nav aria-label="ניווט" className="ms-6 hidden gap-5 text-sm font-medium text-slate-600 md:flex"><a href="#profile">פרופיל נכס</a><a href="#journey">מסע השיפוץ</a><a href="#ai">איך זה עובד</a><a href="#pricing">תמחור</a><a href="#faq">שאלות נפוצות</a></nav>
          <div className="flex-1" /><ThemeToggle /><LinkButton href="/login" variant="ghost">התחברות</LinkButton><LinkButton href="/dashboard" size="md">התנסו במערכת</LinkButton>
        </div>
      </header>

      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute -top-40 start-1/2 h-[520px] w-[520px] rounded-full bg-brand/25 blur-3xl" aria-hidden />
        <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 py-14 lg:grid-cols-2 lg:py-24">
          <div className="animate-rise">
            <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-brand/30 bg-brand-50 px-3 py-1 text-sm text-brand-700"><Sparkles className="h-4 w-4" aria-hidden />משפצים חכם. משלמים נכון.</p>
            <h1 className="text-4xl font-extrabold leading-tight text-ink sm:text-6xl">שיפוץ הבית מתחיל <span className="text-gradient">בהחלטה חכמה</span></h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-slate-600">תכננו את השיפוץ, קבלו הצעות מחיר מותאמות לנכס שלכם והשוו בין קבלנים באמצעות בינה מלאכותית – במקום אחד. כל בית מקבל הדמיה תלת־ממדית משלו.</p>
            <div className="mt-8 flex flex-wrap gap-3"><LinkButton href="/projects/new" size="lg" data-testid="cta-start">התחילו לתכנן שיפוץ</LinkButton><LinkButton href="/dashboard" size="lg" variant="secondary" data-testid="cta-demo">התנסו במערכת</LinkButton><LinkButton href="/register?role=contractor" size="lg" variant="ghost">הצטרפו כקבלן</LinkButton></div>
            <p className="mt-4 text-xs text-slate-500">גרסת הדגמה: נתונים בדיוניים ומחירים להמחשה — ללא הרשמה.</p>
          </div>
          <div className="animate-rise" aria-label="הדמיית תלת־ממד של דירה לדוגמה (איור)"><LandingHouse /></div>
        </div>
      </section>

      <section id="profile" className="mx-auto max-w-7xl px-4 py-16">
        <h2 className="text-3xl font-extrabold">פרופיל דיגיטלי קבוע לנכס שלכם</h2>
        <p className="mt-3 max-w-3xl text-slate-600">מעלים תכנית פעם אחת. כל חדר נשמר עם מידות, פתחים, גובה תקרה והיסטוריית שיפוצים — וכל פרויקט חדש שולף את המידות המאומתות אוטומטית, בלי להקליד שוב.</p>
        <div className="mt-8 grid gap-4 md:grid-cols-3">{[[Map, "תכנית אינטראקטיבית", "בחירת חדר בלחיצה, עריכת צורה, זום ותזוזה."], [ShieldCheck, "מידות מאומתות", "שום מידה לא נחשבת מאומתת לפני אישורכם — המערכת לא ממציאה מידות."], [FileSearch, "צילום מצב לכל פרויקט", "שינוי עתידי בנכס לא משנה חישובים היסטוריים."]].map(([I, t, d]) => { const Icon = I as typeof Map; return <div key={t as string} className="rounded-2xl bg-surface p-6 shadow-card"><Icon className="mb-3 h-6 w-6 text-brand" aria-hidden /><h3 className="font-bold">{t as string}</h3><p className="mt-1 text-sm text-slate-600">{d as string}</p></div>; })}</div>
      </section>

      <section id="journey" className="bg-surface py-16"><div className="mx-auto max-w-7xl px-4"><h2 className="text-3xl font-extrabold">מסע השיפוץ</h2><p className="mt-2 text-slate-600">לחצו על שלב כדי לראות מה קורה בו.</p><JourneyDemo /></div></section>

      <section className="mx-auto grid max-w-7xl gap-6 px-4 py-16 md:grid-cols-2">
        <div className="rounded-2xl bg-surface p-8 shadow-card"><Building2 className="mb-3 h-7 w-7 text-brand" aria-hidden /><h2 className="text-2xl font-extrabold">לבעלי נכסים</h2><ul className="mt-4 space-y-2 text-sm">{["כתב כמויות לפי מידות מאומתות", "השוואת הצעות על בסיס אחיד, כולל מע״מ ועבודות חסרות", "תחזית תקציב בשלושה תרחישים", "ניהול שינויים, חשבוניות ותשלומים"].map((t) => <li key={t} className="flex gap-2"><CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-hidden />{t}</li>)}</ul></div>
        <div className="rounded-2xl bg-navy p-8 text-white shadow-card"><Hammer className="mb-3 h-7 w-7 text-brand-200" aria-hidden /><h2 className="text-2xl font-extrabold text-white">לקבלנים</h2><ul className="mt-4 space-y-2 text-sm">{["בקשות רלוונטיות לתחום ולאזור שלכם", "מידות וכתב כמויות מוכנים — פחות ביקורי הערכה", "הגשת הצעה מפורטת על אותו כתב כמויות", "ביקורות מאומתות מפרויקטים שהושלמו בפלטפורמה בלבד"].map((t) => <li key={t} className="flex gap-2"><CheckCircle2 className="h-4 w-4 shrink-0 text-brand-200" aria-hidden />{t}</li>)}</ul><p className="mt-3 text-xs text-white/60">אזור הקבלנים נמצא בפיתוח (שלב 4).</p><LinkButton href="/register?role=contractor" className="mt-5" variant="secondary">הצטרפו כקבלן</LinkButton></div>
      </section>

      <section id="ai" className="bg-surface py-16"><div className="mx-auto max-w-7xl px-4"><h2 className="text-3xl font-extrabold">מה המערכת עושה — ומה לא</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-3">{[[Sparkles, "קורא מסמכים במכשיר שלכם", "ייבוא הצעות וחשבוניות מ-PDF או תמונה בזיהוי טקסט מקומי. התוצאה תמיד מוצגת לבדיקה ולאישור לפני שהיא משפיעה על החישוב."], [Calculator, "חישובים בקוד", "כל הסכומים והכמויות מחושבים באופן דטרמיניסטי, לא על ידי מודל שפה."], [TrendingUp, "עוזר מבוסס כללים", "הסבר על פערים בין הצעות, תחזית חריגה ושאלות ממוקדות לקבלן — מתוך נתוני הפרויקט שלכם, עם סימון מה מאומת ומה הנחה."]].map(([I, t, d]) => { const Icon = I as typeof Map; return <div key={t as string} className="rounded-2xl bg-canvas p-6"><Icon className="mb-2 h-6 w-6 text-brand" aria-hidden /><h3 className="font-bold">{t as string}</h3><p className="mt-1 text-sm text-slate-600">{d as string}</p></div>; })}</div>
        <p className="mt-4 text-sm text-slate-500">אין כרגע שימוש בבינה מלאכותית חיצונית: שום מסמך או תמונה לא נשלחים לצד שלישי לצורך ניתוח.</p></div></section>

      <section id="pricing" className="mx-auto max-w-7xl px-4 py-16"><h2 className="text-3xl font-extrabold">תמחור</h2><p className="mt-2 text-sm text-slate-500">הערכות תמחור ראשוניות שטרם אומתו. גביית תשלום אינה פעילה בגרסה זו.</p>
        <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-4">{PRICING_PLANS.map((p) => (
          <div key={p.id} className={`rounded-2xl p-6 shadow-card ${"highlight" in p && p.highlight ? "bg-brand text-on-brand" : "bg-surface"}`}><p className="font-bold">{p.name}</p><p className="mt-2 text-3xl font-extrabold">{p.price} <span className="text-sm font-medium opacity-70">{p.unit}</span></p>
            <ul className="mt-4 space-y-1.5 text-sm">{p.features.map((f) => <li key={f} className="flex gap-2"><CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden />{f}</li>)}</ul></div>))}</div></section>

      <section id="faq" className="bg-surface py-16"><div className="mx-auto max-w-3xl px-4"><h2 className="mb-6 text-3xl font-extrabold">שאלות נפוצות</h2>
        <div className="space-y-3">{FAQ.map(([q, a]) => <details key={q} className="rounded-xl border border-slate-200 p-4"><summary className="cursor-pointer font-semibold">{q}</summary><p className="mt-2 text-sm leading-relaxed text-slate-600">{a}</p></details>)}</div></div></section>

      <footer className="bg-navy py-10 text-white/70"><div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 text-sm"><div><p className="font-bold text-white">RenovAI — משפצים חכם. משלמים נכון.</p><p className="mt-1 text-xs">פרויקט לימודי/MVP. אין לראות באומדנים ייעוץ מקצועי או הצעת מחיר מחייבת.</p></div>
        <div className="max-w-md text-xs"><p className="mb-1 flex items-center gap-1 font-bold text-white"><ShieldCheck className="h-4 w-4" aria-hidden />פרטיות</p>תכניות, כתובות, תמונות וחשבוניות הם מידע רגיש. בגרסה זו הכול נשמר בדפדפן שלכם בלבד. בשלב הבא: אחסון פרטי, הרשאות ברמת מסד נתונים ושיתוף רק בהסכמה מפורשת.</div>
        <div className="flex items-center gap-1 text-xs"><ReceiptText className="h-4 w-4" aria-hidden /> תכנון וניהול שיפוצים</div></div></footer>
    </div>
  );
}
