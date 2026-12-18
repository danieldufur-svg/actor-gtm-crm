"use client";

import { useOptimistic, useTransition } from "react";
import { setPipeline, setQualificationAnswer } from "@/app/actions";
import { fitSummary, QUALIFICATION_CRITERIA, SITE_QUALIFICATION_CRITERIA, type CriterionId, type Qualification } from "@/lib/qualification";
import { PIPELINES } from "@/lib/rentals";

const BTN = {
  yes: { on: "bg-live text-white border-live", off: "bg-white text-ink border-line hover:border-live" },
  no: { on: "bg-quiet text-white border-quiet", off: "bg-white text-ink border-line hover:border-quiet" },
} as const;

/** Yes / No buttons per question; clicking the chosen answer again clears it. Saves on click. */
export function QualificationChecklist({ accountId, answers, machineHint }: { accountId: string; answers: Qualification; machineHint: string | null }) {
  const [q, apply] = useOptimistic(answers, (s: Qualification, m: { id: string; v: "yes" | "no" | "" }) => {
    const next = { ...s } as Record<string, string>;
    if (m.v) next[m.id] = m.v;
    else delete next[m.id];
    return next as Qualification;
  });
  const [, start] = useTransition();
  const set = (id: string, v: "yes" | "no" | "") =>
    start(async () => {
      apply({ id, v });
      await setQualificationAnswer(accountId, id, v);
    });
  const lead = fitSummary(q);
  return (
    <>
      <Checklist
        title="Lead qualification"
        subtitle="Is this a fit for Actor? Answer what you know; leave the rest blank."
        criteria={QUALIFICATION_CRITERIA}
        q={q}
        set={set}
        machineHint={machineHint}
        footer={lead.met >= 4 && lead.failed === 0 ? <>Looks like a fit. Tick <b>Qualified</b> at the top when you agree.</> : null}
      />
      <Checklist
        title="Site qualification"
        subtitle="Will a deployment on their site work for Actor and for them?"
        criteria={SITE_QUALIFICATION_CRITERIA}
        q={q}
        set={set}
        machineHint={null}
        footer={fitSummary(q, SITE_QUALIFICATION_CRITERIA).met === SITE_QUALIFICATION_CRITERIA.length ? <>Site is ready for a pilot.</> : null}
      />
    </>
  );
}

function Checklist({
  title, subtitle, criteria, q, set, machineHint, footer,
}: {
  title: string;
  subtitle: string;
  criteria: readonly { id: CriterionId; label: string; hint: string }[];
  q: Qualification;
  set: (id: string, v: "yes" | "no" | "") => void;
  machineHint: string | null;
  footer: React.ReactNode;
}) {
  const fit = fitSummary(q, criteria);
  return (
    <section className="bg-white border border-line rounded-xl" aria-label={title}>
      <div className="flex flex-wrap gap-3 justify-between items-center px-5 py-4 border-b border-line">
        <div className="flex flex-col gap-0.5">
          <h2 className="font-display text-lg font-semibold">{title}</h2>
          <span className="text-xs text-muted">{subtitle}</span>
        </div>
        <span className={`font-mono text-sm px-2.5 py-1 rounded-full ${fit.failed ? "bg-quiet-soft text-quiet" : fit.met === fit.total ? "bg-live-soft text-live" : "bg-[#EEF1F6]"}`}>
          {fit.met}/{fit.total} yes{fit.failed ? ` · ${fit.failed} no` : ""}
        </span>
      </div>
      <ul className="divide-y divide-line">
        {criteria.map((c) => {
          const a = q[c.id];
          return (
            <li key={c.id} className="flex flex-wrap gap-3 items-center justify-between px-5 py-3">
              <div className="flex flex-col gap-0.5 min-w-0 flex-[1_1_260px]">
                <span className="text-sm font-medium">
                  <span className={a === "yes" ? "text-live" : a === "no" ? "text-quiet" : "text-muted"}>{a === "yes" ? "✓" : a === "no" ? "✕" : "•"}</span> {c.label}
                </span>
                <span className="text-xs text-muted">{c.hint}</span>
                {c.id === "actor_machines" && machineHint && <span className="text-xs text-link">From machines logged: {machineHint}</span>}
              </div>
              <div className="flex gap-1.5" role="group" aria-label={c.label}>
                {(["yes", "no"] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={a === v}
                    onClick={() => set(c.id, a === v ? "" : v)}
                    className={`h-8 px-3 rounded-md border text-xs font-semibold capitalize ${a === v ? BTN[v].on : BTN[v].off}`}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
      {footer && <p className="px-5 py-3 text-xs bg-live-soft text-live rounded-b-xl">{footer}</p>}
    </section>
  );
}

export function PipelineSelect({ accountId, value, name }: { accountId: string; value: string; name: string }) {
  const [v, setV] = useOptimistic(value);
  const [, start] = useTransition();
  return (
    <label className="flex items-center gap-1.5 text-xs text-muted">
      Pipeline
      <select
        value={v}
        aria-label={`${name}: pipeline`}
        className="h-9 rounded-md border border-line bg-white px-2 text-sm text-ink"
        onChange={(e) => {
          const next = e.target.value;
          start(async () => {
            setV(next);
            await setPipeline(accountId, next);
          });
        }}
      >
        {PIPELINES.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
      </select>
    </label>
  );
}
