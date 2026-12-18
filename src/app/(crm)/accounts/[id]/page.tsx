import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { addComment, addContact, addMachine, addMachinesBulk } from "@/app/actions";
import { CompanyProfileControls, FitPicker, QualifiedCheckbox, TemperaturePicker } from "@/components/lead-controls";
import { PipelineSelect, QualificationChecklist } from "@/components/qualification-checklist";
import { isActorMachine, MACHINE_KINDS, MACHINE_MAKES, machineHint, toQualification } from "@/lib/qualification";
import { RemoveMachineButton } from "@/components/remove-machine";
import { DeleteCompanyButton } from "@/components/delete-company";
import { PIPELINES, pipelineStageOf, stageLabelOf } from "@/lib/rentals";
import { ContactItem, Field, TONE } from "@/components/contact-item";
import { SubmitButton } from "@/components/submit-button";
import { getAccountDetail } from "@/lib/queries";
import { contactedLine, outcomeLabel, outcomeTone, REACH_LABEL } from "@/lib/calls";
import { categoryLabel, mediumLabel } from "@/lib/outreach";
import { formatAgo, isQuiet, isStreaming, STAGE_LABEL } from "@/lib/pipeline";

type Params = Promise<{ id: string }>;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function AccountPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<p className="text-muted">Loading company…</p>}>
      <AccountData params={params} />
    </Suspense>
  );
}

const KIND_LABEL: Record<string, string> = {
  call: "Call",
  email: "Cold email",
  gift_basket: "Gift basket",
  sms: "Text",
  site_visit: "Site visit",
  walk_up: "Walk-up",
  agreement: "Agreement",
  install: "Install",
  note: "Note",
  system: "System",
};

async function AccountData({ params }: { params: Params }) {
  await connection();
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const now = new Date();
  const d = await getAccountDetail(id, now);
  if (!d) notFound();
  const a = d.account;
  const total = d.contacts.length;

  return (
    <>
      <nav className="text-[13px] text-muted">
        <Link href={PIPELINES.find((p) => p.id === a.pipeline)?.href ?? "/"} className="text-link hover:underline">
          {PIPELINES.find((p) => p.id === a.pipeline)?.label ?? "Pipeline"}
        </Link> /{" "}
        <Link href="/accounts" className="text-link hover:underline">Companies</Link> / {a.name}
      </nav>
      <div className="flex justify-end -mt-3">
        <DeleteCompanyButton id={a.id} name={a.name} />
      </div>

      <header className="bg-card border border-line rounded-xl px-6 py-5 flex flex-wrap gap-5 justify-between items-start">
        <div className="flex flex-col gap-2.5 min-w-0">
          <div className="flex flex-wrap gap-3 items-center">
            <h1 className="font-display text-3xl font-semibold">{a.name}</h1>
            <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${a.stage === "live" && a.pipeline === "demo" ? "bg-live-soft text-live" : "bg-chip"}`}>
              {a.pipeline === "rental" ? `Rental · ${stageLabelOf("rental", a.rentalStage)}` : a.pipeline === "sales" ? `Sales · ${stageLabelOf("sales", a.salesStage)}` : STAGE_LABEL[a.stage]}
            </span>
            {a.isSample && <span className="text-[10px] uppercase tracking-wide text-muted">Sample</span>}
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-muted">
            {categoryLabel(a.category) && <span>{categoryLabel(a.category)}</span>}

            {a.city && <span>{a.city}</span>}
            {mediumLabel(a.outreachMedium) && <span>Outreach: {mediumLabel(a.outreachMedium)}</span>}
            {a.licenseNumber && <span>CSLB {a.licenseNumber}{a.licenseClasses ? ` · ${a.licenseClasses}` : ""}</span>}
            {a.score !== null && <span>Score {a.score}</span>}
          </div>
          {a.nextStep && <span className="text-sm">Next: {a.nextStep}</span>}
          <span className={`text-sm ${d.lastContacted ? "" : "text-muted italic"}`}>
            {contactedLine(d.lastContacted, pipelineStageOf(a), (t) => formatAgo(t, now))}
            {d.lastContacted && (
              <span className="text-muted">
                {" "}({d.lastContacted.at.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/Los_Angeles" })})
              </span>
            )}
          </span>
        </div>
        <div className="flex flex-col gap-3 items-start">
          <QualifiedCheckbox accountId={a.id} qualified={a.qualified} name={a.name} withLabel />
          <TemperaturePicker accountId={a.id} value={a.temperature} name={a.name} />
          <FitPicker accountId={a.id} value={a.fit} name={a.name} />
          <CompanyProfileControls accountId={a.id} type={a.type} size={a.companySize} name={a.name} />
          <PipelineSelect accountId={a.id} value={a.pipeline} name={a.name} />
        </div>
      </header>

      <QualificationChecklist accountId={a.id} answers={toQualification(a.qualification)} machineHint={machineHint(d.machines)} />

      <section className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3" aria-label="Who you've reached">
        <Stat label="People here" value={total} />
        <Stat label={REACH_LABEL.not_contacted} value={d.reach.not_contacted} />
        <Stat label={REACH_LABEL.reached_out} value={d.reach.reached_out} />
        <Stat label={REACH_LABEL.talked} value={d.reach.talked} accent />
      </section>

      <div className="flex flex-wrap gap-4 items-start">
        <section className="flex-[3_1_640px] min-w-0 flex flex-col gap-3">
          <div className="bg-card border border-line rounded-[10px] overflow-hidden">
            <div className="flex flex-wrap justify-between items-center gap-2 px-4 py-3.5 border-b border-line">
              <h2 className="font-display text-[17px] font-semibold">People at {a.name}</h2>
              {total > 0 && (
                <span className="text-xs text-muted">
                  Reached {total - d.reach.not_contacted} of {total}
                </span>
              )}
            </div>
            {total === 0 ? (
              <p className="p-4 text-sm text-muted">No one added here yet. Add the first person below.</p>
            ) : (
              <ul className="divide-y divide-line">
                {d.contacts.map((c) => (
                  <ContactItem key={c.id} c={c} now={now} showCompany={false} />
                ))}
              </ul>
            )}
          </div>

          <details className="bg-card border border-line rounded-[10px] px-4 py-3 group" open={total === 0}>
            <summary className="cursor-pointer text-sm font-semibold list-none flex items-center gap-2">
              <span className="text-lg leading-none group-open:rotate-45 transition-transform">+</span> Add someone at {a.name}
            </summary>
            <form action={addContact} className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-3 items-end">
              <input type="hidden" name="accountId" value={a.id} />
              <Field name="name" label="Name" required />
              <Field name="role" label="Role" />
              <Field name="phone" label="Phone" type="tel" />
              <Field name="email" label="Email" type="email" />
              <SubmitButton label="Save contact" pendingLabel="Saving…" primary />
            </form>
          </details>

          <section className="bg-card border border-line rounded-[10px] px-4 py-3.5 flex flex-col gap-2.5" aria-label="Machines">
            <div className="flex justify-between items-baseline gap-2">
              <h2 className="font-display text-[17px] font-semibold">Machines</h2>
              {d.machines.length > 0 && (
                <span className="text-xs text-muted">
                  {d.machines.length} logged · {d.machines.filter(isActorMachine).length} Actor works on
                </span>
              )}
            </div>
            {d.machines.length === 0 && <p className="text-sm text-muted">No machines logged yet.</p>}
            {d.machines.map((m) => {
              const dep = m.deployment;
              const status = !dep ? "Not instrumented" : isStreaming(dep, now) ? "Streaming" : isQuiet(dep, now) ? "Quiet" : "Awaiting data";
              const color = !dep ? "text-muted" : isStreaming(dep, now) ? "text-live" : isQuiet(dep, now) ? "text-quiet" : "text-amber-text";
              const name = [m.year, m.make, m.model].filter(Boolean).join(" ");
              return (
                <div key={m.id} className="flex flex-col gap-0.5 text-[13px] border-b border-line last:border-0 pb-2 last:pb-0">
                  <div className="flex justify-between gap-2">
                    <span className="font-medium">
                      {name}
                      {isActorMachine(m) && <span className="ml-1.5 text-[11px] px-1.5 py-0.5 rounded bg-live-soft text-live font-normal">Actor machine</span>}
                    </span>
                    <span className={`${color} shrink-0`}>● {status}</span>
                  </div>
                  <div className="flex justify-between gap-2 text-xs text-muted">
                    <span>{[m.kind, m.hourMeter != null && `${m.hourMeter.toLocaleString()} h`, m.serial && `S/N ${m.serial}`].filter(Boolean).join(" · ") || "\u00a0"}</span>
                    {!dep && <RemoveMachineButton id={m.id} name={name} />}
                  </div>
                </div>
              );
            })}
            <details className="group">
              <summary className="cursor-pointer text-sm font-medium text-ink list-none">+ Add machine</summary>
              <form action={addMachine} className="grid grid-cols-2 gap-2 mt-2.5">
                <input type="hidden" name="accountId" value={a.id} />
                <label className="flex flex-col gap-1 text-xs text-muted col-span-2">
                  Kind
                  <select name="kind" defaultValue="Excavator" className="h-9 rounded-md border border-line bg-card px-2 text-sm text-ink">
                    {MACHINE_KINDS.map((k) => <option key={k}>{k}</option>)}
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-xs text-muted">
                  Make *
                  <input name="make" required list="machine-makes" placeholder="Cat" className="h-9 rounded-md border border-line px-2 text-sm text-ink" />
                </label>
                <label className="flex flex-col gap-1 text-xs text-muted">
                  Model
                  <input name="model" placeholder="336" className="h-9 rounded-md border border-line px-2 text-sm text-ink" />
                </label>
                <label className="flex flex-col gap-1 text-xs text-muted">
                  Year
                  <input name="year" inputMode="numeric" maxLength={4} placeholder="2019" className="h-9 rounded-md border border-line px-2 text-sm text-ink" />
                </label>
                <label className="flex flex-col gap-1 text-xs text-muted">
                  Hour meter
                  <input name="hours" inputMode="numeric" placeholder="4,200" className="h-9 rounded-md border border-line px-2 text-sm text-ink" />
                </label>
                <label className="flex flex-col gap-1 text-xs text-muted col-span-2">
                  How many
                  <input name="quantity" type="number" min={1} max={50} defaultValue={1} className="h-9 rounded-md border border-line px-2 text-sm text-ink" />
                </label>
                <label className="flex flex-col gap-1 text-xs text-muted col-span-2">
                  Serial (optional)
                  <input name="serial" className="h-9 rounded-md border border-line px-2 text-sm text-ink" />
                </label>
                <datalist id="machine-makes">{MACHINE_MAKES.map((mk) => <option key={mk} value={mk} />)}</datalist>
                <div className="col-span-2"><SubmitButton label="Add machine" pendingLabel="Adding…" primary /></div>
              </form>
              <form action={addMachinesBulk} className="flex flex-col gap-2 mt-3 pt-3 border-t border-line">
                <input type="hidden" name="accountId" value={a.id} />
                <label className="flex flex-col gap-1 text-xs text-muted">
                  Or paste a list, one per line
                  <textarea name="list" rows={4} placeholder={"Excavator, Cat 336\nWheel loader, Cat 950 GC\nCat 262D3 x3"} className="rounded-md border border-line px-2 py-1.5 text-sm text-ink font-mono" />
                </label>
                <div><SubmitButton label="Add all" pendingLabel="Adding…" /></div>
              </form>
            </details>
          </section>
        </section>

        <aside className="flex-[1_1_300px] min-w-0 flex flex-col gap-4">
          <section className="bg-card border border-line rounded-[10px] px-4 py-3.5 flex flex-col gap-3" aria-label="Comments">
            <h2 className="font-display text-[17px] font-semibold">Comments</h2>
            <form action={addComment} className="flex flex-col gap-2">
              <input type="hidden" name="accountId" value={a.id} />
              <label className="sr-only" htmlFor="comment">Add a comment</label>
              <textarea id="comment" name="comment" required rows={3} placeholder="What you learned, what they need, what's next" className="rounded-md border border-line bg-card px-2.5 py-2 text-[15px]" />
              <div className="self-end"><SubmitButton label="Add comment" pendingLabel="Saving…" primary /></div>
            </form>
            {d.comments.length === 0 ? (
              <p className="text-sm text-muted">No comments yet.</p>
            ) : (
              <ol className="flex flex-col gap-3">
                {d.comments.map((c) => (
                  <li key={c.id} className="flex flex-col gap-0.5 text-[13px] border-l-2 border-line pl-3">
                    <span className="text-xs text-muted font-mono">
                      {c.at.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Los_Angeles" })}
                    </span>
                    <span className="whitespace-pre-line">{c.text}</span>
                  </li>
                ))}
              </ol>
            )}
          </section>

          <section className="bg-card border border-line rounded-[10px] px-4 py-3.5 flex flex-col gap-3">
            <h2 className="font-display text-[17px] font-semibold">Activity</h2>
            {d.timeline.length === 0 && <p className="text-sm text-muted">Nothing yet.</p>}
            {d.timeline.map((t) => (
              <div key={t.id} className="flex flex-col gap-0.5 text-[13px]">
                <div className="flex justify-between gap-2">
                  <b className="font-medium">
                    {KIND_LABEL[t.kind] ?? t.kind}
                    {t.contactName ? ` · ${t.contactName}` : ""}
                  </b>
                  <span className="text-xs text-muted font-mono shrink-0">{formatAgo(t.at, now)}</span>
                </div>
                {t.outcome && (
                  <span className={`self-start text-[11px] px-1.5 py-0.5 rounded ${TONE[outcomeTone(t.outcome) ?? "pending"]}`}>{outcomeLabel(t.outcome)}</span>
                )}
                <span className="text-muted">{t.summary}</span>
              </div>
            ))}
          </section>

          {d.permits.length > 0 && (
            <section className="bg-card border border-line rounded-[10px] px-4 py-3.5 flex flex-col gap-2.5">
              <h2 className="font-display text-[17px] font-semibold">Permits</h2>
              {d.permits.map((p) => (
                <div key={p.id} className="flex flex-col text-[13px]">
                  <span>
                    <span className="font-mono text-xs mr-1.5">{p.score}</span>
                    {p.address}, {p.city}
                  </span>
                  <span className="text-xs text-muted line-clamp-2">{p.description}</span>
                </div>
              ))}
            </section>
          )}
        </aside>
      </div>
    </>
  );
}

function Stat({ label, value, accent }: { label: string; value: number; accent?: boolean }) {
  return (
    <div className="bg-card border border-line rounded-[10px] px-4 py-3.5 flex flex-col gap-1.5">
      <span className="text-xs text-muted">{label}</span>
      <span className={`font-mono text-[26px] font-medium ${accent ? "text-live" : ""}`}>{value}</span>
    </div>
  );
}

