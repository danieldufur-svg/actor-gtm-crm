import Link from "next/link";
import { logCall } from "@/app/actions";
import { SubmitButton } from "@/components/submit-button";
import { RemoveContactButton } from "@/components/remove-contact";
import type { ContactRow } from "@/lib/queries";
import {
  CALL_OUTCOMES,
  formatPhone,
  OUTREACH_KINDS,
  outcomeLabel,
  outcomeTone,
  outreachKindLabel,
  REACH_LABEL,
  telHref,
  type ReachStatus,
} from "@/lib/calls";
import { formatAgo, STAGE_LABEL } from "@/lib/pipeline";
import type { Stage } from "@/db/schema";

export const TONE = {
  good: "bg-live-soft text-live",
  pending: "bg-amber-soft text-[#7A5600]",
  bad: "bg-quiet-soft text-quiet",
} as const;

export const REACH_STYLE: Record<ReachStatus, string> = {
  not_contacted: "bg-[#EEF1F6] text-ink",
  reached_out: "bg-amber-soft text-[#7A5600]",
  talked: "bg-live-soft text-live",
};

export function ReachBadge({ reach }: { reach: ReachStatus }) {
  return <span className={`self-start text-[11px] font-medium px-1.5 py-0.5 rounded ${REACH_STYLE[reach]}`}>{REACH_LABEL[reach]}</span>;
}

/** One person: how to reach them, whether you have, and a form to log the next touch. */
export function ContactItem({ c, now, showCompany = true }: { c: ContactRow; now: Date; showCompany?: boolean }) {
  const tone = outcomeTone(c.calls.lastOutcome);
  return (
    <li className="px-4 py-3.5 flex flex-col gap-3">
      <div className="grid grid-cols-1 md:grid-cols-[minmax(0,2fr)_minmax(0,1.3fr)_minmax(0,1.1fr)_88px] gap-x-6 gap-y-2 items-start">
        <div className="flex flex-col gap-0.5 min-w-0">
          <div className="flex items-center gap-2">
            <b className="text-[15px]">{c.name}</b>
            {c.isSample && <span className="text-[10px] uppercase tracking-wide text-muted">Sample</span>}
          </div>
          <span className="text-[13px] text-muted">
            {c.role ?? "No role"}
            {showCompany && (
              <>
                {" · "}
                <Link href={`/accounts/${c.accountId}`} className="text-link hover:underline">
                  {c.accountName}
                </Link>
                {" · "}
                {STAGE_LABEL[c.stage as Stage] ?? c.stage}
              </>
            )}
          </span>
          <RemoveContactButton id={c.id} name={c.name} />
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
          <ReachBadge reach={c.calls.reach} />
          {c.calls.count > 0 && (
            <span className="text-xs text-muted">
              Last: {outreachKindLabel(c.calls.lastKind)}
              {c.calls.lastOutcome && (
                <>
                  {" · "}
                  <span className={`px-1 rounded ${TONE[tone ?? "pending"]}`}>{outcomeLabel(c.calls.lastOutcome)}</span>
                </>
              )}
              <br />
              {c.calls.count} touch{c.calls.count > 1 ? "es" : ""} · {formatAgo(c.calls.lastAt, now)}
            </span>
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
          Log outreach{c.history.length > 0 ? ` · history (${c.history.length})` : ""}
        </summary>
        <div className="mt-2 flex flex-wrap gap-4">
          <form action={logCall} className="flex-[2_1_360px] grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-2 items-end">
            <input type="hidden" name="contactId" value={c.id} />
            <label className="flex flex-col gap-1 text-xs text-muted">
              How
              <select name="kind" defaultValue="call" className="h-9 rounded-md border border-line bg-white px-2 text-sm text-ink">
                {OUTREACH_KINDS.map((k) => (
                  <option key={k.id} value={k.id}>{k.label}</option>
                ))}
              </select>
            </label>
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
            <SubmitButton label="Save" pendingLabel="Saving…" primary />
          </form>
          {c.history.length > 0 && (
            <ol className="flex-[1_1_240px] flex flex-col gap-2 text-[13px]">
              {c.history.map((h, i) => (
                <li key={i} className="flex flex-col">
                  <span className="text-xs text-muted">
                    {h.at.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Los_Angeles" })} ·{" "}
                    {outreachKindLabel(h.kind)} · {outcomeLabel(h.outcome)}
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

export function Field({ name, label, type = "text", required, list }: { name: string; label: string; type?: string; required?: boolean; list?: string }) {
  return (
    <label className="flex flex-col gap-1 text-xs text-muted">
      {label}
      <input name={name} type={type} required={required} list={list} className="h-9 rounded-md border border-line bg-white px-2 text-sm text-ink" />
    </label>
  );
}
