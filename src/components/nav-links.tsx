"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV = [
  { href: "/", label: "Pipeline" },
  { href: "/contacts", label: "Contacts" },
  { href: "#", label: "Accounts" },
  { href: "#", label: "Machines" },
  { href: "#", label: "Deployments" },
  { href: "#", label: "Field log" },
];

export function NavLinks() {
  const path = usePathname();
  return (
    <ul className="flex flex-col gap-0.5 text-sm">
      {NAV.map((n) => {
        const active = n.href !== "#" && (n.href === "/" ? path === "/" : path.startsWith(n.href));
        return (
          <li key={n.label}>
            <Link
              href={n.href}
              aria-current={active ? "page" : undefined}
              className={`block px-3 py-2 rounded-md ${active ? "bg-[#26282B] text-white" : n.href === "#" ? "text-[#7d8087]" : "hover:bg-[#1c1e20]"}`}
            >
              {n.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
