import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { addContact, logCall } from "../actions";
import { SubmitButton } from "@/components/submit-button";
import { getContacts, getRecentCalls, type ContactFilter, type ContactRow } from "@/lib/queries";
import { CALL_OUTCOMES, formatPhone, outcomeLabel, outcomeTone, telHref } from "@/lib/calls";
import { formatAgo, STAGE_LABEL } from "@/lib/pipeline";
import type { Stage } from "@/db/schema";

type SearchParams = Promise<{ q?: string; status?: string; outcome?: string }>;

export default function ContactsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="font-display text-3xl font-semibold">Contacts</h1>
        <span className="text-sm text-muted">Everyone you can reach, and who you&apos;ve called</span>
      </header>
      <Suspense fallback={<p className="text-muted">Loading contacts…</p>}>
        <ContactsData searchParams={searchParams} />
      </Suspense>
    </>
  );
}

const TONE = {
  good: "bg-live-soft text-live",
  pending: "bg-amber-soft text-[#7A5600]",
  bad: "bg-quiet-soft text-quiet",
} as const;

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
    `px-3 h-8 inline-flex items-center rounded-full border text-[13px] ${active ? "bg-ink text-white border-ink" : "bg-white border-line hover:bg-ground"}`;

  return (
    <>
      <section className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3">
        <Stat label="Contacts" value={counts.all} />
        <Stat label="Not called yet" value={counts.notCalled} />
        <Stat label="Called" value={counts.called} />
        <Stat label="Calls today" value={counts.callsToday} />
      </section>

      <section className="flex flex-wrap gap-3 items-center justify-between">
        <div className="flex flex-wrap gap-2 items-center">
          <Link href={href({ status: undefined, outcome: undefined })} className={chip(!filter.status && !filter.outcome)}>All</Link>
          <Link href={href({ status: "not_called", outcome: undefined })} className={chip(filter.status === "not_called")}>
            Not called yet <span className="ml-1.5 font-mono text-[11px] opacity-70">{counts.notCalled}</span>
          </Link>
          <Link href={href({ status: "called", outcome: undefined })} className={chip(filter.status === "called" && !filter.outcome)}>
            Called <span className="ml-1.5 font-mono text-[11px] opacity-70">{counts.called}</span>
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
          <button className="h-9 px-3 rounded-md bg-ink text-white text-sm font-medium">Search</button>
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
          <h2 className="font-display text-[17px] font-semibold">Recent calls</h2>
          {recent.length === 0 && <p className="text-sm text-muted">No calls logged yet.</p>}
          {recent.map((r) => (
            <div key={r.id} className="flex flex-col gap-0.5 text-[13px]">
              <div className="flex justify-between gap-2">
                <b className="font-medium">{r.contactName ?? r.accountName}</b>
                <span className="text-xs text-muted font-mono">{formatAgo(r.at, now)}</span>
              </div>
              <span className="text-xs text-muted">{r.accountName}</span>
              {r.outcome && <span className={`self-start text-[11px] px-1.5 py-0.5 rounded ${TONE[outcomeTone(r.outcome) ?? "pending"]}`}>{outcomeLabel(r.outcome)}</span>}
            </div>
          ))}
        </aside>
      </div>
    </>
  );
}

function ContactItem({ c, now }: { c: ContactRow; now: Date }) {
  const tone = outcomeTone(c.calls.lastOutcome);
  return (
    <li className="px-4 py-3.5 flex flex-col gap-3">
      <div className="grid grid-cols-1 md:grid-cols-[minmax(0,2fr)_minmax(0,1.3fr)_minmax(0,1fr)_88px] gap-x-6 gap-y-2 items-start">
        <div className="flex flex-col gap-0.5 min-w-0">
          <div className="flex items-center gap-2">
            <b className="text-[15px]">{c.name}</b>
            {c.isSample && <span className="text-[10px] uppercase tracking-wide text-muted">Sample</span>}
          </div>
          <span className="text-[13px] text-muted">
            {c.role ? `${c.role} · ` : ""}
            {c.accountName} · {STAGE_LABEL[c.stage as Stage] ?? c.stage}
          </span>
        </div>

        <div className="flex flex-col gap-0.5 text-[13px] min-w-0 break-words">
          {c.phone ? (
            <a href={telHref(c.phone)} className="text-link hover:underline font-mono">{formatPhone(c.phone)}</a>
          ) : (
            <span className="text-muted">No phone</span>
          )}
          {c.email ? <a href={`mailto:${c.email}`} className="text-link hover:underline">{c.email}</a> : <span className="text-muted">No email</span>}
        </div>

        <div className="flex flex-col gap-1 text-[13px] min-w-0">
          {c.calls.status === "not_called" ? (
            <span className="self-start text-[11px] px-1.5 py-0.5 rounded bg-[#EEF1F6]">Not called yet</span>
          ) : (
            <>
              <span className={`self-start text-[11px] px-1.5 py-0.5 rounded ${TONE[tone ?? "pending"]}`}>{outcomeLabel(c.calls.lastOutcome)}</span>
              <span className="text-xs text-muted">
                {c.calls.count} call{c.calls.count > 1 ? "s" : ""} · last {formatAgo(c.calls.lastAt, now)}
              </span>
            </>
          )}
        </div>

        {c.phone ? (
          <a href={telHref(c.phone)} className="h-10 px-4 inline-flex items-center justify-center rounded-md bg-live text-white text-sm font-semibold">
            Call
          </a>
        ) : (
          <span />
        )}
      </div>

      <details className="group">
        <summary className="cursor-pointer text-[13px] text-link list-none">
          Log a call{c.history.length > 0 ? ` · history (${c.history.length})` : ""}
        </summary>
        <div className="mt-2 flex flex-wrap gap-4">
          <form action={logCall} className="flex-[2_1_360px] grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-2 items-end">
            <input type="hidden" name="contactId" value={c.id} />
            <label className="flex flex-col gap-1 text-xs text-muted">
              Outcome
              <select name="outcome" required defaultValue="" className="h-9 rounded-md border border-line bg-white px-2 text-sm text-ink">
                <option value="" disabled>Choose…</option>
                {CALL_OUTCOMES.map((o) => (
                  <option key={o.id} value={o.id}>{o.label}</option>
                ))}
              </select>
            </label>
            <Field name="nextStep" label="Next step (optional)" />
            <label className="flex flex-col gap-1 text-xs text-muted col-span-full">
              Notes
              <textarea name="notes" rows={2} className="rounded-md border border-line bg-white px-2 py-1.5 text-sm text-ink" />
            </label>
            <SubmitButton label="Save call" pendingLabel="Saving…" primary />
          </form>
          {c.history.length > 0 && (
            <ol className="flex-[1_1_240px] flex flex-col gap-2 text-[13px]">
              {c.history.map((h, i) => (
                <li key={i} className="flex flex-col">
                  <span className="text-xs text-muted">
                    {h.at.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Los_Angeles" })} · {outcomeLabel(h.outcome)}
                  </span>
                  <span>{h.summary}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </details>
    </li>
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

function Field({ name, label, type = "text", required, list }: { name: string; label: string; type?: string; required?: boolean; list?: string }) {
  return (
    <label className="flex flex-col gap-1 text-xs text-muted">
      {label}
      <input name={name} type={type} required={required} list={list} className="h-9 rounded-md border border-line bg-white px-2 text-sm text-ink" />
    </label>
  );
}
