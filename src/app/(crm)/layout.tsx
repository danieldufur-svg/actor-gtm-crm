import { Sidebar } from "@/components/sidebar";

/** CRM screens: sidebar + work area. Standalone pages (like the landing page) sit outside this group. */
export default function CrmLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex flex-wrap">
      <Sidebar />
      <main className="flex-[999_1_640px] min-w-0 px-4 py-5 md:px-8 md:py-7 flex flex-col gap-6">{children}</main>
    </div>
  );
}
