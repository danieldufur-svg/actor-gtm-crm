"use client";

import Link from "next/link";
import { useOptimistic, useState, useTransition, type DragEvent } from "react";
import { moveStage } from "@/app/actions";
import type { Stage } from "@/db/schema";
import { categoryLabel, mediumLabel } from "@/lib/outreach";
import { formatAgo, MANUAL_STAGES, STAGE_LABEL, STAGE_ORDER } from "@/lib/pipeline";
import { lastContactedText } from "@/lib/calls";
import type { PipelineCard } from "@/lib/queries";
import { QualifiedCheckbox, TemperaturePicker } from "./lead-controls";

const SOURCE_LABEL: Record<string, string> = {
  permit: "Permit", cslb: "CSLB", places: "Places", dealer_network: "Dealer network", walk_up: "Walk-up",
  referral: "Referral", fleet_rental: "Fleet renter", manual_import: "Added", job_posting: "Job opening",
  website_demo: "Website demo", instagram_ad: "Instagram ad", enr_ad: "ENR ad",
};

type Move = { id: string; to: Stage };

/**
 * Drag a card to another column to change its stage. "Move to" on each card does the same
 * for keyboards and phones (touch screens don't support drag-and-drop). Installed and Live
 * aren't drop targets: they follow the installed hardware.
 */
export function PipelineBoard({ cards }: { cards: PipelineCard[] }) {
  const [shown, applyMove] = useOptimistic(cards, (state: PipelineCard[], m: Move) =>
    state.map((c) => (c.id === m.id ? { ...c, stage: m.to, quietDays: null } : c)),
  );
  const [, startTransition] = useTransition();
  const [dragging, setDragging] = useState<PipelineCard | null>(null);
  const [over, setOver] = useState<Stage | null>(null);
  const [toast, setToast] = useState<{ text: string; ok: boolean } | null>(null);

  const move = (card: PipelineCard, to: Stage) => {
    if (card.stage === to) return;
    if (!card.movable || !MANUAL_STAGES.includes(to)) {
      setToast({ ok: false, text: !card.movable ? "This account has hardware installed; its stage follows the machines" : `${STAGE_LABEL[to]} is set automatically once hardware is installed and reporting` });
      return;
    }
    startTransition(async () => {
      applyMove({ id: card.id, to });
      const res = await moveStage(card.id, to);
      setToast({ ok: res.ok, text: res.message });
    });
  };

  const onDrop = (e: DragEvent, to: Stage) => {
    e.preventDefault();
    setOver(null);
    if (dragging) move(dragging, to);
    setDragging(null);
  };

  return (
    <>
      <p className="text-xs text-muted -mb-1">
        Drag a card to change its stage, or use <b>Move to</b> on the card. Installed and Live update on their own from
        the hardware. Deals untouched for 14+ days are flagged quiet.
      </p>
      <section className="flex gap-3 overflow-x-auto pb-1" aria-label="Pipeline board">
        {STAGE_ORDER.map((s) => {
          const col = shown.filter((c) => c.stage === s).sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
          const machines = col.reduce((n, c) => n + c.machines, 0);
          const droppable = MANUAL_STAGES.includes(s);
          const highlight = dragging && over === s && droppable && dragging.movable;
          return (
            <div
              key={s}
              onDragOver={(e) => {
                if (droppable && dragging?.movable) {
                  e.preventDefault();
                  setOver(s);
                }
              }}
              onDragLeave={() => setOver((o) => (o === s ? null : o))}
              onDrop={(e) => onDrop(e, s)}
              className={`flex-[1_0_180px] flex flex-col gap-2.5 rounded-lg p-1 -m-1 transition-colors ${highlight ? "bg-[#E7EEFB] outline-2 outline-dashed outline-link" : ""} ${dragging && !droppable ? "opacity-60" : ""}`}
            >
              <div className={`flex flex-col gap-0.5 ${s === "live" ? "text-live" : "text-muted"}`}>
                <div className="flex justify-between text-xs font-semibold tracking-[.06em] uppercase">
                  <span>{STAGE_LABEL[s]}</span>
                  <span>{col.length}</span>
                </div>
                <span className="text-[11px] font-mono">{machines} machine{machines === 1 ? "" : "s"}</span>
              </div>
              {col.map((c) => (
                <Card key={c.id} c={c} onMove={move} onDragStart={() => setDragging(c)} onDragEnd={() => { setDragging(null); setOver(null); }} />
              ))}
            </div>
          );
        })}
      </section>
      {toast && (
        <div
          role="status"
          className={`fixed left-1/2 -translate-x-1/2 bottom-6 z-50 rounded-lg px-4 py-2.5 text-sm shadow-lg ${toast.ok ? "bg-ink text-white" : "bg-quiet text-white"}`}
          onAnimationEnd={() => setToast(null)}
          style={{ animation: "fadeout 3.2s forwards" }}
        >
          {toast.text}
        </div>
      )}
    </>
  );
}

function Card({ c, onMove, onDragStart, onDragEnd }: { c: PipelineCard; onMove: (c: PipelineCard, to: Stage) => void; onDragStart: () => void; onDragEnd: () => void }) {
  const live = c.stage === "live";
  return (
    <article
      draggable={c.movable}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", c.id);
        onDragStart();
      }}
      onDragEnd={onDragEnd}
      className={`bg-white border rounded-lg p-3 flex flex-col gap-2 ${c.movable ? "cursor-grab active:cursor-grabbing" : ""} ${live ? "border-[#BFE3CD]" : c.quietDays ? "border-[#F2C9C5]" : "border-line"}`}
    >
      <div className="flex gap-2 items-start">
        <span className="pt-0.5"><QualifiedCheckbox accountId={c.id} qualified={c.qualified} name={c.name} /></span>
        <Link href={`/accounts/${c.id}`} draggable={false} className="flex-1 text-sm font-bold text-ink hover:text-link hover:underline">
          {c.name}
        </Link>
        {c.isSample && <span className="text-[10px] uppercase tracking-wide text-muted pt-0.5">Sample</span>}
      </div>
      <div className="flex items-center gap-2">
        <TemperaturePicker accountId={c.id} value={c.temperature} name={c.name} compact />
        <span className={`text-[11px] ${c.qualified ? "text-live font-medium" : "text-muted"}`}>{c.qualified ? "Qualified" : "Not qualified"}</span>
      </div>
      <div className="flex gap-1.5 flex-wrap text-[11px]">
        <span className="bg-amber-soft px-[7px] py-0.5 rounded">
          {SOURCE_LABEL[c.source] ?? c.source}
          {c.city ? ` · ${c.city}` : ""}
        </span>
        {c.category ? (
          <span className="bg-[#E7EEFB] px-[7px] py-0.5 rounded">{categoryLabel(c.category)}</span>
        ) : (
          <span className="bg-[#EEF1F6] px-[7px] py-0.5 rounded capitalize">{c.type.replace("_", " ")}</span>
        )}
        {c.outreachMedium && <span className="bg-[#F3E9FB] px-[7px] py-0.5 rounded">{mediumLabel(c.outreachMedium)}</span>}
        {c.streaming > 0 && <span className="bg-live-soft text-live px-[7px] py-0.5 rounded">● {c.streaming} streaming</span>}
        {c.quiet > 0 && <span className="bg-quiet-soft text-quiet px-[7px] py-0.5 rounded">● {c.quiet} quiet</span>}
      </div>
      {c.nextStep && <span className="text-xs text-muted">Next: {c.nextStep}</span>}
      <span className={`text-[11px] ${c.lastContacted ? "text-ink" : "text-muted italic"}`}>
        {lastContactedText(c.lastContacted && { ...c.lastContacted, at: new Date(c.lastContacted.at) }, (d) => formatAgo(d))}
      </span>
      {c.latestComment && (
        <p className="text-xs text-ink bg-ground rounded px-2 py-1.5 line-clamp-2" title={c.latestComment}>
          &ldquo;{c.latestComment}&rdquo;
        </p>
      )}
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="font-mono text-muted">{c.machines > 0 ? `${c.machines} machine${c.machines === 1 ? "" : "s"}` : "fleet size ?"}</span>
        {c.quietDays && <span className="font-mono font-semibold text-quiet">{c.quietDays}d quiet</span>}
      </div>
      {c.movable && (
        <label className="flex items-center gap-1.5 text-[11px] text-muted">
          <span>Move to</span>
          <select
            value=""
            onChange={(e) => e.target.value && onMove(c, e.target.value as Stage)}
            className="h-7 flex-1 rounded border border-line bg-white px-1 text-[11px] text-ink"
            aria-label={`Move ${c.name} to another stage`}
          >
            <option value="">{STAGE_LABEL[c.stage]}</option>
            {MANUAL_STAGES.filter((s) => s !== c.stage).map((s) => (
              <option key={s} value={s}>{STAGE_LABEL[s]}</option>
            ))}
          </select>
        </label>
      )}
    </article>
  );
}
