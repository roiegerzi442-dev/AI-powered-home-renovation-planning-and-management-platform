import Link from "next/link";
import { BarChart3, Building2, Calculator, CheckCircle2, FileSearch, Hammer, Map, ReceiptText, ShieldCheck, Sparkles, TrendingUp } from "lucide-react";
import { LinkButton } from "@/components/ui";
import { PRICING_PLANS } from "@/lib/pricing";
import { JourneyDemo } from "@/components/journey-demo";

const FAQ = [
  ["האם המחירים באתר אמיתיים?", "לא. במצב ההדגמה כל המחירים הם הערכות להמחשה בלבד ואינם מחירי שוק מאומתים. מאגר מחירים מאומת ייבנה בעתיד."],
  ["האם המערכת מנתחת את התמונות באמצעות בינה מלאכותית?", "כרגע לא. קריאת מסמכים (PDF ותמונה) נעשית במכשיר שלכם בטכנולוגיית זיהוי טקסט, והחישובים נעשים בקוד. תיעוד מצב הקיים הוא רשימת סימון ידנית, ולא אבחון של ליקויים נסתרים. ניתוח באמצעות AI עשוי להתווסף בעתיד, ותמיד כהצעה שדורשת את אישורכם."],
  ["מה קורה למידות החדרים?", "מידות שחולצו או נערכו נחשבות מועמדות עד שתאשרו אותן. בכל פרויקט נשמר צילום מצב של המידות כך ששינויים עתידיים לא ישנו חישובים קיימים."],
  ["האם הכתובת והתכנית שלי נחשפות לקבלנים?", "לא. לפני שליחת בקשה תראו בדיוק מה ישותף. כתובת מדויקת ותכנית מלאה לא משותפות ללא אישורכם."],
  ["האם יש תשלום באתר?", "גביית תשלום חי אינה חלק מגרסת ה-MVP. התמחור המוצג הוא הנחת עבודה שטרם אומתה."],
];

export default function Landing() {
  return (
    <div className="bg-canvas text-navy">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/85 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center gap-4 px-4 py-3">
          <Link href="/" className="flex items-center gap-2 text-xl font-extrabold"><span className="grid h-9 w-9 place-items-center rounded-xl bg-brand text-white"><BarChart3 className="h-5 w-5" /></span>RenovAI</Link>
          <nav aria-label="ניווט" className="ms-6 hidden gap-5 text-sm font-medium text-slate-600 md:flex"><a href="#profile">פרופיל נכס</a><a href="#journey">מסע השיפוץ</a><a href="#ai">איך זה עובד</a><a href="#pricing">תמחור</a><a href="#faq">שאלות נפוצות</a></nav>
          <div className="flex-1" /><LinkButton href="/login" variant="ghost">התחברות</LinkButton><LinkButton href="/dashboard" size="md">התנסו במערכת</LinkButton>
        </div>
      </header>

      <section className="relative overflow-hidden bg-navy text-white">
        <div className="pointer-events-none absolute -top-40 start-1/2 h-[500px] w-[500px] rounded-full bg-brand/40 blur-3xl" aria-hidden />
        <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 py-16 lg:grid-cols-2 lg:py-24">
          <div className="animate-rise">
            <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-sm"><Sparkles className="h-4 w-4 text-brand-200" aria-hidden />משפצים חכם. משלמים נכון.</p>
            <h1 className="text-4xl font-extrabold leading-tight sm:text-5xl">שיפוץ הבית מתחיל בהחלטה חכמה</h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-slate-300">תכננו את השיפוץ, קבלו הצעות מחיר מותאמות לנכס שלכם והשוו בין קבלנים באמצעות בינה מלאכותית – במקום אחד.</p>
            <div className="mt-8 flex flex-wrap gap-3"><LinkButton href="/projects/new" size="lg" data-testid="cta-start">התחילו לתכנן שיפוץ</LinkButton><LinkButton href="/dashboard" size="lg" variant="secondary" data-testid="cta-demo">התנסו במערכת</LinkButton><LinkButton href="/register?role=contractor" size="lg" variant="ghost" className="text-white hover:bg-white/10">הצטרפו כקבלן</LinkButton></div>
            <p className="mt-4 text-xs text-slate-400">גרסת הדגמה: נתונים בדיוניים ומחירים להמחשה — ללא הרשמה.</p>
          </div>
          <div className="animate-rise rounded-2xl bg-white p-4 text-navy shadow-2xl" aria-label="תצוגה מקדימה של לוח הבקרה (איור)">
            <div className="mb-3 flex items-center justify-between text-xs text-slate-500"><span className="font-bold text-navy">שיפוץ חדר רחצה ראשי</span><span className="rounded-full bg-warning-50 px-2 py-0.5 text-orange-800">איור הדגמה</span></div>
            <div className="grid grid-cols-3 gap-2 text-center text-xs">{[["תקציב", "₪35,000"], ["הצעה נבחרת", "₪32,000"], ["תחזית", "₪34,994"]].map(([k, v]) => <div key={k} className="rounded-xl bg-canvas p-3"><p className="text-slate-500">{k}</p><p className="text-base font-extrabold">{v}</p></div>)}</div>
            <svg viewBox="0 0 250 100" className="mt-3 w-full rounded-xl bg-canvas" role="img" aria-label="איור תכנית קומה"><g stroke="#8A94B2" strokeWidth="1.5"><rect x="5" y="5" width="105" height="55" fill="#EDE7FD" /><rect x="110" y="5" width="48" height="55" fill="#FFF0DB" /><rect x="158" y="5" width="40" height="55" fill="#E3F5EA" /><rect x="5" y="60" width="60" height="35" fill="#E4EEFB" /><rect x="65" y="60" width="45" height="35" fill="#E4EEFB" /><rect x="110" y="60" width="30" height="35" fill="#F0F1F6" /><rect x="140" y="60" width="30" height="25" fill="#CDBDF9" stroke="#7047EB" strokeWidth="2.5" /><rect x="140" y="85" width="30" height="10" fill="#DDEFF2" /></g></svg>
            <div className="mt-3 space-y-1.5 text-xs"><div className="flex justify-between rounded-lg bg-success-50 px-3 py-1.5"><span>קבלן ב׳ — מנורמל</span><b>₪33,327</b></div><div className="flex justify-between rounded-lg bg-warning-50 px-3 py-1.5"><span>קבלן א׳ — חסרים איטום ופינוי</span><b>₪38,055</b></div></div>
          </div>
        </div>
      </section>

      <section id="profile" className="mx-auto max-w-7xl px-4 py-16">
        <h2 className="text-3xl font-extrabold">פרופיל דיגיטלי קבוע לנכס שלכם</h2>
        <p className="mt-3 max-w-3xl text-slate-600">מעלים תכנית פעם אחת. כל חדר נשמר עם מידות, פתחים, גובה תקרה והיסטוריית שיפוצים — וכל פרויקט חדש שולף את המידות המאומתות אוטומטית, בלי להקליד שוב.</p>
        <div className="mt-8 grid gap-4 md:grid-cols-3">{[[Map, "תכנית אינטראקטיבית", "בחירת חדר בלחיצה, עריכת צורה, זום ותזוזה."], [ShieldCheck, "מידות מאומתות", "שום מידה לא נחשבת מאומתת לפני אישורכם — המערכת לא ממציאה מידות."], [FileSearch, "צילום מצב לכל פרויקט", "שינוי עתידי בנכס לא משנה חישובים היסטוריים."]].map(([I, t, d]) => { const Icon = I as typeof Map; return <div key={t as string} className="rounded-2xl bg-white p-6 shadow-card"><Icon className="mb-3 h-6 w-6 text-brand" aria-hidden /><h3 className="font-bold">{t as string}</h3><p className="mt-1 text-sm text-slate-600">{d as string}</p></div>; })}</div>
      </section>

      <section id="journey" className="bg-white py-16"><div className="mx-auto max-w-7xl px-4"><h2 className="text-3xl font-extrabold">מסע השיפוץ</h2><p className="mt-2 text-slate-600">לחצו על שלב כדי לראות מה קורה בו.</p><JourneyDemo /></div></section>

      <section className="mx-auto grid max-w-7xl gap-6 px-4 py-16 md:grid-cols-2">
        <div className="rounded-2xl bg-white p-8 shadow-card"><Building2 className="mb-3 h-7 w-7 text-brand" aria-hidden /><h2 className="text-2xl font-extrabold">לבעלי נכסים</h2><ul className="mt-4 space-y-2 text-sm">{["כתב כמויות לפי מידות מאומתות", "השוואת הצעות על בסיס אחיד, כולל מע״מ ועבודות חסרות", "תחזית תקציב בשלושה תרחישים", "ניהול שינויים, חשבוניות ותשלומים"].map((t) => <li key={t} className="flex gap-2"><CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-hidden />{t}</li>)}</ul></div>
        <div className="rounded-2xl bg-navy p-8 text-white shadow-card"><Hammer className="mb-3 h-7 w-7 text-brand-200" aria-hidden /><h2 className="text-2xl font-extrabold">לקבלנים</h2><ul className="mt-4 space-y-2 text-sm">{["בקשות רלוונטיות לתחום ולאזור שלכם", "מידות וכתב כמויות מוכנים — פחות ביקורי הערכה", "הגשת הצעה מפורטת על אותו כתב כמויות", "ביקורות מאומתות מפרויקטים שהושלמו בפלטפורמה בלבד"].map((t) => <li key={t} className="flex gap-2"><CheckCircle2 className="h-4 w-4 shrink-0 text-brand-200" aria-hidden />{t}</li>)}</ul><p className="mt-3 text-xs text-slate-400">אזור הקבלנים נמצא בפיתוח (שלב 4).</p><LinkButton href="/register?role=contractor" className="mt-5" variant="secondary">הצטרפו כקבלן</LinkButton></div>
      </section>

      <section id="ai" className="bg-white py-16"><div className="mx-auto max-w-7xl px-4"><h2 className="text-3xl font-extrabold">מה המערכת עושה — ומה לא</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-3">{[[Sparkles, "קורא מסמכים במכשיר שלכם", "ייבוא הצעות וחשבוניות מ-PDF או תמונה בזיהוי טקסט מקומי. התוצאה תמיד מוצגת לבדיקה ולאישור לפני שהיא משפיעה על החישוב."], [Calculator, "חישובים בקוד", "כל הסכומים והכמויות מחושבים באופן דטרמיניסטי, לא על ידי מודל שפה."], [TrendingUp, "עוזר מבוסס כללים", "הסבר על פערים בין הצעות, תחזית חריגה ושאלות ממוקדות לקבלן — מתוך נתוני הפרויקט שלכם, עם סימון מה מאומת ומה הנחה."]].map(([I, t, d]) => { const Icon = I as typeof Map; return <div key={t as string} className="rounded-2xl bg-canvas p-6"><Icon className="mb-2 h-6 w-6 text-brand" aria-hidden /><h3 className="font-bold">{t as string}</h3><p className="mt-1 text-sm text-slate-600">{d as string}</p></div>; })}</div>
        <p className="mt-4 text-sm text-slate-500">אין כרגע שימוש בבינה מלאכותית חיצונית: שום מסמך או תמונה לא נשלחים לצד שלישי לצורך ניתוח.</p></div></section>

      <section id="pricing" className="mx-auto max-w-7xl px-4 py-16"><h2 className="text-3xl font-extrabold">תמחור</h2><p className="mt-2 text-sm text-slate-500">הערכות תמחור ראשוניות שטרם אומתו. גביית תשלום אינה פעילה בגרסה זו.</p>
        <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-4">{PRICING_PLANS.map((p) => (
          <div key={p.id} className={`rounded-2xl p-6 shadow-card ${"highlight" in p && p.highlight ? "bg-brand text-white" : "bg-white"}`}><p className="font-bold">{p.name}</p><p className="mt-2 text-3xl font-extrabold">{p.price} <span className="text-sm font-medium opacity-70">{p.unit}</span></p>
            <ul className="mt-4 space-y-1.5 text-sm">{p.features.map((f) => <li key={f} className="flex gap-2"><CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden />{f}</li>)}</ul></div>))}</div></section>

      <section id="faq" className="bg-white py-16"><div className="mx-auto max-w-3xl px-4"><h2 className="mb-6 text-3xl font-extrabold">שאלות נפוצות</h2>
        <div className="space-y-3">{FAQ.map(([q, a]) => <details key={q} className="rounded-xl border border-slate-200 p-4"><summary className="cursor-pointer font-semibold">{q}</summary><p className="mt-2 text-sm leading-relaxed text-slate-600">{a}</p></details>)}</div></div></section>

      <footer className="bg-navy py-10 text-slate-300"><div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 text-sm"><div><p className="font-bold text-white">RenovAI — משפצים חכם. משלמים נכון.</p><p className="mt-1 text-xs">פרויקט לימודי/MVP. אין לראות באומדנים ייעוץ מקצועי או הצעת מחיר מחייבת.</p></div>
        <div className="max-w-md text-xs"><p className="mb-1 flex items-center gap-1 font-bold text-white"><ShieldCheck className="h-4 w-4" aria-hidden />פרטיות</p>תכניות, כתובות, תמונות וחשבוניות הם מידע רגיש. בגרסה זו הכול נשמר בדפדפן שלכם בלבד. בשלב הבא: אחסון פרטי, הרשאות ברמת מסד נתונים ושיתוף רק בהסכמה מפורשת.</div>
        <div className="flex items-center gap-1 text-xs"><ReceiptText className="h-4 w-4" aria-hidden /> מצב הדגמה</div></div></footer>
    </div>
  );
}
