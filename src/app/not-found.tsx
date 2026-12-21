import Link from "next/link";
export default function NotFound() {
  return (
    <div className="grid min-h-screen place-items-center p-6 text-center">
      <div><h1 className="text-2xl font-extrabold">העמוד לא נמצא</h1><p className="mt-2 text-slate-600">ייתכן שהכתובת שגויה או שהעמוד הוסר.</p>
        <Link href="/" className="mt-4 inline-block rounded-xl bg-brand px-5 py-2.5 font-semibold text-white">לדף הבית</Link></div>
    </div>
  );
}
