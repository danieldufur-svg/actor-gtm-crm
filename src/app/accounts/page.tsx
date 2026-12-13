import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { getAccounts } from "@/lib/queries";
import { categoryLabel } from "@/lib/outreach";
import { formatAgo, STAGE_LABEL } from "@/lib/pipeline";

type SearchParams = Promise<{ q?: string }>;

export default function AccountsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <header className="flex flex-wrap gap-4 items-end justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-3xl font-semibold">Companies</h1>
          <span className="text-sm text-muted">Click a company to see everyone there and who you&apos;ve reached</span>
        </div>
        <form action="/accounts" className="flex gap-2">
          <label className="sr-only" htmlFor="q">Search companies</label>
          <input id="q" name="q" placeholder="Company or city" className="h-9 w-56 rounded-md border border-line bg-white px-3 text-sm" />
          <button className="h-9 px-3 rounded-md bg-ink text-white text-sm font-medium">Search</button>
        </form>
      </header>
      <Suspense fallback={<p className="text-muted">Loading companies…</p>}>
        <AccountsData searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function AccountsData({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const { q } = await searchParams;
  const rows = await getAccounts(q);
  const now = new Date();

  return (
    <div className="bg-white border border-line rounded-[10px] overflow-x-auto">
      <table className="w-full text-[13px] border-separate border-spacing-0">
        <thead>
          <tr className="text-[11px] tracking-[.06em] uppercase text-muted bg-[#FAF9F6] text-left [&>th]:px-4 [&>th]:py-2.5 [&>th]:font-semibold [&>th]:border-b [&>th]:border-line">
            <th scope="col" className="w-[32%]">Company</th>
            <th scope="col" className="w-[14%]">Stage</th>
            <th scope="col" className="w-[30%]">People reached</th>
            <th scope="col" className="w-[24%]">Last outreach</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((a) => {
            const reached = a.contactCount - a.reach.not_contacted;
            return (
              <tr key={a.id} className="[&>td]:px-4 [&>td]:py-3 [&>td]:border-b [&>td]:border-line last:[&>td]:border-b-0 hover:bg-[#FAF9F6]">
                <td>
                  <Link href={`/accounts/${a.id}`} className="font-semibold text-[14px] text-ink hover:text-link hover:underline">
                    {a.name}
                  </Link>
                  <div className="text-xs text-muted mt-0.5">
                    {[categoryLabel(a.category), a.city].filter(Boolean).join(" · ") || "—"}
                    {a.isSample && <span className="ml-1.5 uppercase tracking-wide text-[10px]">Sample</span>}
                  </div>
                </td>
                <td>{STAGE_LABEL[a.stage]}</td>
                <td>
                  {a.contactCount === 0 ? (
                    <span className="text-muted">No people added</span>
                  ) : (
                    <div className="flex flex-col gap-1.5">
                      <span>
                        <b>{reached}</b> of {a.contactCount} reached
                        {a.reach.talked > 0 && <span className="text-live"> · {a.reach.talked} talked</span>}
                      </span>
                      <div className="flex h-1.5 rounded overflow-hidden bg-[#EEF1F6] max-w-[220px]" aria-hidden="true">
                        <div className="bg-live" style={{ flex: a.reach.talked }} />
                        <div className="bg-amber" style={{ flex: a.reach.reached_out }} />
                        <div style={{ flex: a.reach.not_contacted }} />
                      </div>
                    </div>
                  )}
                </td>
                <td className="text-muted">{a.lastTouch ? formatAgo(a.lastTouch, now) : "Never"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
