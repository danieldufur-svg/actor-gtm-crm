import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { markDraftSent, runAutomationsNow, saveDraft, skipDraft } from "@/app/actions";
import { SubmitButton } from "@/components/submit-button";
import { getOutbox } from "@/lib/queries";
import { RULES } from "@/lib/automations";
import { gmailComposeUrl, sequenceById } from "@/lib/sequences";

type SearchParams = Promise<{ tab?: string }>;
const TABS = [
  { id: "draft", label: "To send" },
  { id: "sent", label: "Sent" },
  { id: "skipped", label: "Skipped" },
] as const;

export default function OutboxPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <header className="flex flex-wrap gap-4 items-end justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-3xl">Outbox (Clay)</h1>
          <span className="text-sm text-muted max-w-[760px]">
            Emails your automations wrote. The CRM never sends anything itself: open each one in Gmail, check it, send it,
            then press <b className="text-ink">Mark sent</b> so it lands on the company&apos;s timeline and the next step of the sequence gets scheduled.
          </span>
        </div>
        <form action={runAutomationsNow}>
          <SubmitButton label="Run automations now" pendingLabel="Writing drafts…" primary />
        </form>
      </header>
      <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
        <Drafts searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Drafts({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const { tab } = await searchParams;
  const status = tab === "sent" || tab === "skipped" ? tab : "draft";
  const { rows, counts } = await getOutbox(status);
  return (
    <>
      <nav className="flex gap-2" aria-label="Outbox tabs">
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={t.id === "draft" ? "/outbox" : `/outbox?tab=${t.id}`}
            className={`h-8 px-3 inline-flex items-center rounded-full border text-[13px] ${status === t.id ? "bg-brand border-brand text-white" : "border-line bg-card hover:bg-soft"}`}
          >
            {t.label} <span className="ml-1.5 font-mono text-[12px] opacity-80">{counts[t.id] ?? 0}</span>
          </Link>
        ))}
      </nav>
      {rows.length === 0 ? (
        <p className="text-sm text-muted">
          {status === "draft" ? <>Nothing waiting. Press <b className="text-ink">Run automations now</b>, or switch rules on in <Link href="/automations" className="text-link underline">Automations</Link>.</> : "Nothing here yet."}
        </p>
      ) : (
        <ul className="flex flex-col gap-3 max-w-[920px]">
          {rows.map(({ d, accountName, contactName }) => {
            const rule = RULES.find((r) => r.id === d.rule);
            const total = sequenceById(d.sequenceId)?.steps.length ?? 1;
            return (
              <li key={d.id} className="bg-card border border-line rounded-[4px] px-4 py-3.5 flex flex-col gap-2.5">
                <div className="flex flex-wrap gap-x-3 gap-y-1 items-baseline justify-between">
                  <div className="flex flex-wrap gap-x-2 items-baseline">
                    <Link href={`/accounts/${d.accountId}`} className="font-medium hover:underline">{accountName}</Link>
                    <span className="text-[13px] text-muted">
                      to {contactName && !contactName.startsWith("[") ? contactName : "someone"}{" "}
                      {d.toEmail ? <span className="font-mono text-[12px]">&lt;{d.toEmail}&gt;</span> : <span className="text-amber-text">· no email yet, add it in Gmail</span>}
                    </span>
                  </div>
                  <span className="text-[12px] text-muted">
                    {rule?.label ?? d.rule}{total > 1 && ` · step ${d.step} of ${total}`}
                  </span>
                </div>
                <div className="text-sm font-medium">{d.subject}</div>
                <p className="text-[13px] text-muted whitespace-pre-line line-clamp-4">{d.body}</p>
                {status === "draft" ? (
                  <div className="flex flex-wrap gap-2 items-center">
                    <a href={gmailComposeUrl(d.toEmail, d.subject, d.body)} target="_blank" rel="noreferrer" className="h-9 px-4 inline-flex items-center rounded-md bg-brand hover:bg-brand-dark text-white text-sm font-semibold">
                      Open in Gmail ↗
                    </a>
                    <form action={markDraftSent.bind(null, d.id)}><SubmitButton label="Mark sent" pendingLabel="Saving…" /></form>
                    <form action={skipDraft.bind(null, d.id)}><SubmitButton label="Skip" pendingLabel="…" /></form>
                    <details className="w-full">
                      <summary className="text-[13px] text-muted cursor-pointer">Edit before sending</summary>
                      <form action={saveDraft} className="mt-2 flex flex-col gap-2">
                        <input type="hidden" name="id" value={d.id} />
                        <label className="text-xs text-muted flex flex-col gap-1">To
                          <input name="to" type="email" defaultValue={d.toEmail ?? ""} className="h-9 rounded-md border border-line bg-ground px-2 text-sm text-ink" />
                        </label>
                        <label className="text-xs text-muted flex flex-col gap-1">Subject
                          <input name="subject" defaultValue={d.subject} required className="h-9 rounded-md border border-line bg-ground px-2 text-sm text-ink" />
                        </label>
                        <label className="text-xs text-muted flex flex-col gap-1">Body
                          <textarea name="body" defaultValue={d.body} rows={9} required className="rounded-md border border-line bg-ground p-2 text-sm text-ink" />
                        </label>
                        <div><SubmitButton label="Save draft" /></div>
                      </form>
                    </details>
                  </div>
                ) : (
                  <span className="text-[12px] text-muted">{status === "sent" && d.sentAt ? `Sent ${d.sentAt.toLocaleDateString("en-US", { month: "short", day: "numeric" })}` : "Skipped"}</span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
