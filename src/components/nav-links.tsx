"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV = [
  { href: "/", label: "Demos pipeline" },
  { href: "/rentals", label: "Machine rental pipeline" },
  { href: "/sales", label: "Sales pipeline" },
  { href: "/analytics", label: "Analytics" },
  { href: "/contacts", label: "Contacts" },
  { href: "/accounts", label: "Companies" },
  { href: "/jobs", label: "Operator job openings" },
  { href: "/import", label: "Import leads" },
  { href: "#", label: "Machines" },
  { href: "#", label: "Deployments" },
  { href: "#", label: "Field log" },
];

/** `static` renders the links with no active highlight (the Suspense fallback). */
export function NavLinks(props: { static?: boolean }) {
  return props.static ? <Links path="" /> : <ActiveLinks />;
}

function ActiveLinks() {
  return <Links path={usePathname()} />;
}

function Links({ path }: { path: string }) {
  return (
    <ul className="flex flex-col gap-0.5 text-sm">
      {NAV.map((n) => {
        const active = !!path && n.href !== "#" && (n.href === "/" ? path === "/" : path.startsWith(n.href));
        return (
          <li key={n.label}>
            <Link
              href={n.href}
              aria-current={active ? "page" : undefined}
              className={`block px-3 py-2 rounded-md ${active ? "bg-stone-soft text-ink font-medium" : n.href === "#" ? "text-[#a3a3a3]" : "text-[#3a3a3a] hover:bg-[#f3f2ee]"}`}
            >
              {n.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
