import Link from "next/link";

const NAV = [
  { href: "/", label: "Pipeline" },
  { href: "#", label: "Accounts" },
  { href: "#", label: "Machines" },
  { href: "#", label: "Deployments" },
  { href: "#", label: "Field log" },
  { href: "#", label: "Lead sources" },
];

// Status reflects what is actually wired up; update as each adapter goes live.
const INTEGRATIONS: { name: string; status: "live" | "mock" | "planned" }[] = [
  { name: "CSV lead import", status: "live" },
  { name: "City permits", status: "planned" },
  { name: "CSLB licenses", status: "planned" },
  { name: "Gmail", status: "planned" },
  { name: "Twilio SMS", status: "planned" },
  { name: "Cal.com", status: "planned" },
  { name: "Dropbox Sign", status: "planned" },
  { name: "Telematics (AEMP)", status: "mock" },
  { name: "Slack alerts", status: "planned" },
];

const DOT = { live: "text-[#6FCF97]", mock: "text-[#F2C14E]", planned: "text-[#9A9DA4]" };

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
      <ul className="flex flex-col gap-0.5 text-sm">
        {NAV.map((n) => (
          <li key={n.label}>
            <Link
              href={n.href}
              className={`block px-3 py-2 rounded-md ${n.label === "Pipeline" ? "bg-[#26282B] text-white" : "hover:bg-[#1c1e20]"}`}
            >
              {n.label}
            </Link>
          </li>
        ))}
      </ul>
      <div className="flex flex-col gap-2.5 text-xs">
        <span className="text-[11px] tracking-[.08em] uppercase text-[#9A9DA4]">Integrations</span>
        {INTEGRATIONS.map((i) => (
          <div key={i.name} className="flex justify-between gap-2">
            <span>{i.name}</span>
            <span className={DOT[i.status]}>● {i.status}</span>
          </div>
        ))}
      </div>
    </nav>
  );
}
