import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import type { ReactNode } from "react";
import { Navbar } from "@/components/Navbar";
import { ToastHost } from "@/components/ui/Toast";
import { StoreProvider } from "@/lib/store";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "FloodPulse AI", template: "%s · FloodPulse AI" },
  description: "FloodPulse AI turns scattered flood distress reports into verified, policy-checked, human-approved medical dispatches that anyone can audit.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
      <body className="flex min-h-dvh flex-col">
        <StoreProvider>
          <Navbar />
          <main id="main" className="flex-1">{children}</main>
          <footer className="border-t border-slate-200 bg-white"><p className="mx-auto max-w-7xl px-4 py-5 text-xs text-slate-600 sm:px-6">Demo data. SOPs and ratios are illustrative, not clinical or government guidance.</p></footer>
          <ToastHost />
        </StoreProvider>
      </body>
    </html>
  );
}
