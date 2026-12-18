import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";

export const metadata: Metadata = {
  title: "Actor Labs GTM CRM (prototype)",
  description: "Lead-to-live pipeline for heavy-equipment deployments. Prototype with sample data.",
  robots: { index: false, follow: false },
  applicationName: "GTM CRM",
  appleWebApp: { capable: true, title: "GTM CRM", statusBarStyle: "black" },
};

export const viewport: Viewport = { themeColor: "#25272a", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full bg-ground font-sans text-ink">{children}</body>
    </html>
  );
}
