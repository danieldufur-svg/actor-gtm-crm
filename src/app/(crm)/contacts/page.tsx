import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { addContact } from "@/app/actions";
import { ContactItem, Field, TONE } from "@/components/contact-item";
import { SubmitButton } from "@/components/submit-button";
import { getContacts, getRecentCalls, type ContactFilter } from "@/lib/queries";
import { CALL_OUTCOMES, outcomeLabel, outcomeTone, outreachKindLabel } from "@/lib/calls";
import { formatAgo } from "@/lib/pipeline";

type SearchParams = Promise<{ q?: string; status?: string; outcome?: string }>;

export default function ContactsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="font-display text-3xl font-semibold">Contacts</h1>
        <span className="text-sm text-muted">Everyone you can reach, and who you&apos;ve reached out to</span>
      </header>
      <Suspense fallback={<p className="text-muted">Loading contacts…</p>}>
        <ContactsData searchParams={searchParams} />
      </Suspense>
    </>
  );
}


async function ContactsData({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const sp = await searchParams;
  const filter: ContactFilter = {
    q: sp.q,
    status: sp.status === "called" || sp.status === "not_called" ? sp.status : undefined,
    outcome: CALL_OUTCOMES.some((o) => o.id === sp.outcome) ? sp.outcome : undefined,
  };
  const [{ contacts, counts, accountNames }, recent] = await Promise.all([getContacts(filter), getRecentCalls()]);
  const now = new Date();

  const href = (next: Partial<ContactFilter>) => {
    const q = new URLSearchParams();
    const merged = { ...filter, ...next };
    for (const [k, v] of Object.entries(merged)) if (v) q.set(k, String(v));
    const s = q.toString();
    return s ? `/contacts?${s}` : "/contacts";
  };
  const chip = (active: boolean) =>
    `px-3 h-8 inline-flex items-center rounded-full border text-[13px] ${active ? "bg-brand text-white border-brand" : "bg-white border-line hover:bg-ground"}`;

  return (
    <>
      <section className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3">
        <Stat label="Contacts" value={counts.all} />
        <Stat label="Not contacted yet" value={counts.notCalled} />
        <Stat label="Reached out" value={counts.called} />
        <Stat label="Outreach today" value={counts.callsToday} />
      </section>

      <section className="flex flex-wrap gap-3 items-center justify-between">
        <div className="flex flex-wrap gap-2 items-center">
          <Link href={href({ status: undefined, outcome: undefined })} className={chip(!filter.status && !filter.outcome)}>All</Link>
          <Link href={href({ status: "not_called", outcome: undefined })} className={chip(filter.status === "not_called")}>
            Not contacted yet <span className="ml-1.5 font-mono text-[11px] opacity-70">{counts.notCalled}</span>
          </Link>
          <Link href={href({ status: "called", outcome: undefined })} className={chip(filter.status === "called" && !filter.outcome)}>
            Reached out <span className="ml-1.5 font-mono text-[11px] opacity-70">{counts.called}</span>
          </Link>
          <Link href={href({ status: "called", outcome: "callback" })} className={chip(filter.outcome === "callback")}>Call back</Link>
          <Link href={href({ status: "called", outcome: "voicemail" })} className={chip(filter.outcome === "voicemail")}>Left voicemail</Link>
        </div>
        <form action="/contacts" className="flex gap-2">
          {filter.status && <input type="hidden" name="status" value={filter.status} />}
          <label className="sr-only" htmlFor="q">Search contacts</label>
          <input
            id="q"
            name="q"
            defaultValue={filter.q}
            placeholder="Name, company, phone, email"
            className="h-9 w-64 rounded-md border border-line bg-white px-3 text-sm"
          />
          <button className="h-9 px-3 rounded-md bg-brand hover:bg-brand-dark text-white text-sm font-medium">Search</button>
        </form>
      </section>

      <details className="bg-white border border-line rounded-[10px] px-4 py-3 group">
        <summary className="cursor-pointer text-sm font-semibold list-none flex items-center gap-2">
          <span className="text-lg leading-none group-open:rotate-45 transition-transform">+</span> Add contact
        </summary>
        <form action={addContact} className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-3 items-end">
          <Field name="name" label="Name" required />
          <Field name="company" label="Company" required list="companies" />
          <datalist id="companies">
            {accountNames.map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
          <Field name="role" label="Role" />
          <Field name="phone" label="Phone" type="tel" />
          <Field name="email" label="Email" type="email" />
          <SubmitButton label="Save contact" pendingLabel="Saving…" primary />
        </form>
      </details>

      <div className="flex flex-wrap gap-4 items-start">
        <section className="flex-[3_1_640px] min-w-0 bg-white border border-line rounded-[10px] overflow-hidden">
          {contacts.length === 0 ? (
            <p className="p-4 text-sm text-muted">No contacts match. Add one above, or import with <code>npm run import:vcf</code>.</p>
          ) : (
            <ul className="divide-y divide-line">
              {contacts.map((c) => (
                <ContactItem key={c.id} c={c} now={now} />
              ))}
            </ul>
          )}
        </section>

        <aside className="flex-[1_1_280px] min-w-0 bg-white border border-line rounded-[10px] px-4 py-3.5 flex flex-col gap-3">
          <h2 className="font-display text-[17px] font-semibold">Recent outreach</h2>
          {recent.length === 0 && <p className="text-sm text-muted">Nothing logged yet.</p>}
          {recent.map((r) => (
            <div key={r.id} className="flex flex-col gap-0.5 text-[13px]">
              <div className="flex justify-between gap-2">
                <b className="font-medium">{r.contactName ?? r.accountName}</b>
                <span className="text-xs text-muted font-mono">{formatAgo(r.at, now)}</span>
              </div>
              <span className="text-xs text-muted">
                <Link href={`/accounts/${r.accountId}`} className="text-link hover:underline">{r.accountName}</Link> · {outreachKindLabel(r.kind)}
              </span>
              {r.outcome && <span className={`self-start text-[11px] px-1.5 py-0.5 rounded ${TONE[outcomeTone(r.outcome) ?? "pending"]}`}>{outcomeLabel(r.outcome)}</span>}
            </div>
          ))}
        </aside>
      </div>
    </>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="bg-white border border-line rounded-[10px] px-4 py-3.5 flex flex-col gap-1.5">
      <span className="text-xs text-muted">{label}</span>
      <span className="font-mono text-[26px] font-medium">{value}</span>
    </div>
  );
}
