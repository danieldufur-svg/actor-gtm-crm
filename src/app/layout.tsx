import type { Metadata } from "next";
import "@fontsource-variable/inter";
import "@fontsource-variable/space-grotesk";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";
import { Sidebar } from "@/components/sidebar";

export const metadata: Metadata = {
  title: "Actor GTM CRM (prototype)",
  description: "Lead-to-live pipeline for heavy-equipment deployments. Prototype with sample data.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-wrap bg-ground font-sans text-ink">
        <Sidebar />
        <main className="flex-[999_1_640px] min-w-0 px-8 py-7 flex flex-col gap-6">{children}</main>
      </body>
    </html>
  );
}
