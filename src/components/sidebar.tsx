import { NavLinks } from "./nav-links";
import { Suspense } from "react";
import { connection } from "next/server";
import { getIntegrationStatus } from "@/lib/queries";


const DOT = { live: "text-[#6FCF97]", mock: "text-[#F2C14E]", error: "text-[#FF8A80]", planned: "text-[#9A9DA4]" };

export function Sidebar() {
  return (
    <nav className="flex-[1_1_232px] max-w-full bg-panel text-[#C9CBD0] px-[18px] py-6 flex flex-col gap-7">
      <div className="flex items-center gap-2.5">
        <div className="size-7 rounded-md bg-amber" aria-hidden="true" />
        <div className="flex flex-col">
          <span className="font-display font-bold tracking-[.14em] text-white text-[15px]">ACTOR GTM</span>
          <span className="text-[11px] text-[#9A9DA4]">Prototype</span>
        </div>
      </div>
      <Suspense fallback={<NavLinks static />}>
        <NavLinks />
      </Suspense>
      <div className="flex flex-col gap-2.5 text-xs">
        <span className="text-[11px] tracking-[.08em] uppercase text-[#9A9DA4]">Integrations</span>
        <Suspense fallback={<span className="text-[#9A9DA4]">Loading…</span>}>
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
        <span>{i.name}</span>
        <span className={DOT[i.status]}>● {i.status}</span>
      </div>
      {i.detail && <span className="text-[11px] text-[#9A9DA4]">{i.detail}</span>}
    </div>
  ));
}
