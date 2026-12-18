import { NavLinks } from "./nav-links";
import { Suspense } from "react";
import { connection } from "next/server";
import { getIntegrationStatus } from "@/lib/queries";
import Link from "next/link";


const DOT = { live: "text-live", mock: "text-amber-text", error: "text-quiet", planned: "text-[#8a8d94]" };

export function Sidebar() {
  return (
    <nav className="flex-[1_1_232px] max-w-full bg-panel text-ink border-r border-line px-[18px] py-6 flex flex-col gap-7">
      <div className="flex items-center gap-2.5">
        <div className="size-6 shrink-0 rounded-md bg-ink" aria-hidden="true" />
        <div className="flex flex-col leading-tight">
          <span className="font-display text-[16px]">Actor Labs GTM CRM</span>
          <span className="text-[11px] text-muted">Prototype · not an official Actor product</span>
        </div>
      </div>
      <Suspense fallback={<NavLinks static />}>
        <NavLinks />
      </Suspense>
      <div className="flex flex-col gap-2.5 text-xs">
        <span className="text-[11px] tracking-[.08em] uppercase text-muted">Integrations</span>
        <Suspense fallback={<span className="text-muted">Loading…</span>}>
          <Integrations />
        </Suspense>
      </div>
    </nav>
  );
}

async function Integrations() {
  await connection();
  const list = await getIntegrationStatus();
  return list.map((i) => (
    <div key={i.name} className="flex flex-col gap-0.5">
      <div className="flex justify-between gap-2">
        {i.href ? <Link href={i.href} className="underline decoration-line underline-offset-2 hover:text-white">{i.name}</Link> : <span>{i.name}</span>}
        <span className={DOT[i.status]}>● {i.status}</span>
      </div>
      {i.detail && <span className="text-[11px] text-muted">{i.detail}</span>}
    </div>
  ));
}
