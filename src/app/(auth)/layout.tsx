import Link from "next/link";
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (<div className="grid min-h-screen place-items-center bg-canvas p-4"><div className="w-full max-w-md"><Link href="/" className="mb-6 block text-center text-2xl font-extrabold text-navy">Renov<span className="text-brand">AI</span></Link>{children}</div></div>);
}
