"use client";
export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="grid min-h-screen place-items-center p-6 text-center">
      <div><h1 className="text-2xl font-extrabold">משהו השתבש</h1><p className="mt-2 text-slate-600">אירעה תקלה לא צפויה. הנתונים ששמרתם לא נפגעו.</p>
        <button onClick={reset} className="mt-4 rounded-xl bg-brand px-5 py-2.5 font-semibold text-white">נסו שוב</button></div>
    </div>
  );
}
