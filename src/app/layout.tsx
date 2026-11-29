import type { Metadata } from "next";
import { Heebo } from "next/font/google";
import { StoreProvider } from "@/components/store";
import "./globals.css";

const heebo = Heebo({ subsets: ["hebrew", "latin"], variable: "--font-heebo", display: "swap" });

export const metadata: Metadata = {
  title: "RenovAI — משפצים חכם. משלמים נכון.",
  description: "תכננו, תמחרו והשוו שיפוצים עם פרופיל דיגיטלי קבוע לנכס שלכם.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="he" dir="rtl" className={heebo.variable}>
      <body className="min-h-screen font-sans"><StoreProvider>{children}</StoreProvider></body>
    </html>
  );
}
