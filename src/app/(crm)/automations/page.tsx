import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { runAutomationsNow, setRuleEnabled, setSenderName } from "@/app/actions";
import { SubmitButton } from "@/components/submit-button";
import { getAutomationsOverview } from "@/lib/queries";
import { RULES } from "@/lib/automations";
import { sequenceById, SEQUENCES } from "@/lib/sequences";

export default function AutomationsPage() {
  return (
    <>
      <header className="flex flex-wrap gap-4 items-end justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-3xl">Automations (Clay)</h1>
          <span className="text-sm text-muted max-w-[760px]">
            Rules that watch the pipeline and write the next email for you. They run every morning and whenever you press
            Run now. Drafts wait in the <Link href="/outbox" className="text-link underline">Outbox</Link>; nothing is sent until you send it.
          </span>
        </div>
        <form action={runAutomationsNow}>
          <SubmitButton label="Run now" pendingLabel="Writing drafts…" primary />
        </form>
      </header>
      <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
        <Rules />
      </Suspense>
      <section className="flex flex-col gap-3 max-w-[920px]">
        <h2 className="font-display text-xl">Sequences</h2>
        <p className="text-[13px] text-muted">
          Merge fields: <code>{"{first_name}"}</code>, <code>{"{company}"}</code>, <code>{"{city}"}</code>, <code>{"{machines}"}</code>,{" "}
          <code>{"{first_line}"}</code> (from the Enrich page). Templates live in <code>src/lib/sequences.ts</code>.
        </p>
        {SEQUENCES.map((s) => (
          <details key={s.id} className="bg-card border border-line rounded-[4px] px-4 py-3">
            <summary className="cursor-pointer flex flex-wrap gap-x-3 items-baseline">
              <span className="font-medium">{s.label}</span>
              <span className="text-[13px] text-muted">{s.audience} · {s.steps.length} {s.steps.length === 1 ? "email" : "emails"}</span>
            </summary>
            <ol className="mt-3 flex flex-col gap-3">
              {s.steps.map((st, i) => (
                <li key={i} className="border-l-2 border-line pl-3 flex flex-col gap-1">
                  <span className="text-[12px] text-muted font-mono">Day {st.day}</span>
                  <span className="text-sm font-medium">{st.subject}</span>
                  <p className="text-[13px] text-muted whitespace-pre-line">{st.body}</p>
                </li>
              ))}
            </ol>
          </details>
        ))}
      </section>
    </>
  );
}

async function Rules() {
  await connection();
  const { settings, counts, lastRun } = await getAutomationsOverview();
  const on = new Set(settings.enabled);
  return (
    <section className="flex flex-col gap-3 max-w-[920px]">
      <div className="flex flex-wrap gap-4 items-end justify-between">
        <h2 className="font-display text-xl">Rules</h2>
        <span className="text-[12px] text-muted">
          Last run: {lastRun?.finishedAt ? `${lastRun.finishedAt.toLocaleString("en-US", { timeZone: "America/Denver", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })} · ${lastRun.stats.drafted ?? 0} drafted` : "never"}
        </span>
      </div>
      {RULES.map((r) => {
        const c = counts[r.id] ?? {};
        const enabled = on.has(r.id);
        return (
          <div key={r.id} className="bg-card border border-line rounded-[4px] px-4 py-3.5 flex flex-wrap gap-4 items-center justify-between">
            <div className="flex flex-col gap-1 max-w-[620px]">
              <span className="font-medium">{r.label}</span>
              <span className="text-[13px] text-muted">{r.description}</span>
              <span className="text-[12px] text-muted font-mono">
                {c.draft ?? 0} waiting · {c.sent ?? 0} sent · {c.skipped ?? 0} skipped · sequence: {sequenceById(r.sequence)?.label}
              </span>
            </div>
            <form action={setRuleEnabled.bind(null, r.id, !enabled)}>
              <button className={`h-9 px-4 rounded-full text-sm font-semibold border ${enabled ? "bg-brand border-brand text-white" : "border-line bg-ground text-muted"}`} aria-pressed={enabled}>
                {enabled ? "On" : "Off"}
              </button>
            </form>
          </div>
        );
      })}
      <form action={setSenderName} className="flex flex-wrap gap-2 items-end">
        <label className="text-xs text-muted flex flex-col gap-1">Sign emails as
          <input name="sender" defaultValue={settings.sender} className="h-9 w-48 rounded-md border border-line bg-ground px-2 text-sm text-ink" />
        </label>
        <SubmitButton label="Save" />
      </form>
    </section>
  );
}
