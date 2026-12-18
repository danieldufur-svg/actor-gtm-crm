"use client";

import Link from "next/link";
import { useActionState, useEffect, useOptimistic, useRef, useTransition } from "react";
import { createLead, setCompanyProfile, setFit, setQualified, setTemperature, type NewLeadResult } from "@/app/actions";
import { COMPANY_SIZES, COMPANY_TYPES, FITS, CONTACT_MEDIUMS, PROSPECT_CATEGORIES, TEMPERATURES } from "@/lib/outreach";

export const TEMP_STYLE: Record<string, string> = {
  hot: "bg-[#FDE2DF] text-[#A1251B] border-[#F4B8B1]",
  warm: "bg-[#FFF0D1] text-[#7A5600] border-[#F2D58C]",
  cold: "bg-[#E3EEFB] text-[#1E4C94] border-[#B9D0F0]",
};

// Written out in full so Tailwind keeps them.
const RADIO_STYLE: Record<string, string> = {
  hot: "has-checked:bg-[#FDE2DF] has-checked:text-[#A1251B] has-checked:border-[#F4B8B1]",
  warm: "has-checked:bg-[#FFF0D1] has-checked:text-[#7A5600] has-checked:border-[#F2D58C]",
  cold: "has-checked:bg-[#E3EEFB] has-checked:text-[#1E4C94] has-checked:border-[#B9D0F0]",
};

/** Checkbox next to a lead's name. Saves immediately. */
export function QualifiedCheckbox({ accountId, qualified, name, withLabel }: { accountId: string; qualified: boolean; name: string; withLabel?: boolean }) {
  const [value, setOptimistic] = useOptimistic(qualified);
  const [, start] = useTransition();
  return (
    <label className="inline-flex items-center gap-1.5 cursor-pointer select-none shrink-0" title={value ? "Qualified" : "Not qualified"}>
      <input
        type="checkbox"
        checked={value}
        onChange={(e) => {
          const next = e.target.checked;
          start(async () => {
            setOptimistic(next);
            await setQualified(accountId, next);
          });
        }}
        aria-label={`${name}: qualified`}
        className="size-4 accent-[#1F7A4D] cursor-pointer"
      />
      {withLabel && <span className={`text-xs font-medium ${value ? "text-live" : "text-muted"}`}>{value ? "Qualified" : "Not qualified"}</span>}
    </label>
  );
}

const FIT_STYLE: Record<string, string> = {
  good: "bg-live-soft text-live border-[#BFE3CD]",
  fine: "bg-[#EEF1F6] text-ink border-line",
  poor: "bg-quiet-soft text-quiet border-[#F2C9C5]",
};

/** Fit tag: how good a target they are, separate from how interested. Saves on change. */
export function FitPicker({ accountId, value, name, compact }: { accountId: string; value: string | null; name: string; compact?: boolean }) {
  const [fit, setOptimistic] = useOptimistic(value);
  const [, start] = useTransition();
  return (
    <select
      value={fit ?? ""}
      aria-label={`${name}: fit`}
      title="Fit: how good a target they are for Actor"
      className={`${compact ? "h-7 text-xs px-1.5" : "h-9 text-sm px-2"} rounded-full border font-semibold ${fit ? FIT_STYLE[fit] : "bg-white text-muted border-line"}`}
      onChange={(e) => {
        const next = e.target.value;
        start(async () => {
          setOptimistic(next || null);
          await setFit(accountId, next);
        });
      }}
    >
      <option value="">Fit?</option>
      {FITS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
    </select>
  );
}

/** Hot / Warm / Cold. Compact = one small dropdown pill (cards); otherwise three buttons (company page). */
export function TemperaturePicker({ accountId, value, compact, name }: { accountId: string; value: string | null; compact?: boolean; name: string }) {
  const [temp, setOptimistic] = useOptimistic(value);
  const [, start] = useTransition();
  const save = (next: string | null) =>
    start(async () => {
      setOptimistic(next);
      await setTemperature(accountId, next);
    });

  if (compact) {
    return (
      <select
        value={temp ?? ""}
        onChange={(e) => save(e.target.value || null)}
        aria-label={`${name}: temperature`}
        className={`h-6 rounded-full border px-1.5 text-[11px] font-semibold cursor-pointer ${temp ? TEMP_STYLE[temp] : "bg-white text-muted border-line"}`}
      >
        <option value="">Temp?</option>
        {TEMPERATURES.map((t) => (
          <option key={t.id} value={t.id}>{t.label}</option>
        ))}
      </select>
    );
  }
  return (
    <div role="group" aria-label={`${name}: temperature`} className="inline-flex gap-1.5">
      {TEMPERATURES.map((t) => (
        <button
          key={t.id}
          type="button"
          aria-pressed={temp === t.id}
          onClick={() => save(temp === t.id ? null : t.id)}
          className={`h-9 px-3.5 rounded-full border text-sm font-semibold ${temp === t.id ? TEMP_STYLE[t.id] : "bg-white text-muted border-line hover:bg-ground"}`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

/** Company type and size dropdowns (company page). Save on change. */
export function CompanyProfileControls({ accountId, type, size, name }: { accountId: string; type: string; size: string | null; name: string }) {
  const [t, setT] = useOptimistic(type);
  const [z, setZ] = useOptimistic(size ?? "");
  const [, start] = useTransition();
  const cls = "h-9 rounded-md border border-line bg-white px-2 text-sm text-ink";
  return (
    <div className="flex flex-wrap gap-2 items-center">
      <label className="flex items-center gap-1.5 text-xs text-muted">
        Type
        <select
          value={t}
          aria-label={`${name}: company type`}
          className={cls}
          onChange={(e) => { const v = e.target.value; start(async () => { setT(v); await setCompanyProfile(accountId, "type", v); }); }}
        >
          {COMPANY_TYPES.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
        </select>
      </label>
      <label className="flex items-center gap-1.5 text-xs text-muted">
        Size
        <select
          value={z}
          aria-label={`${name}: company size`}
          className={cls}
          onChange={(e) => { const v = e.target.value; start(async () => { setZ(v); await setCompanyProfile(accountId, "size", v); }); }}
        >
          <option value="">Unknown</option>
          {COMPANY_SIZES.map((o) => <option key={o} value={o}>{o} employees</option>)}
        </select>
      </label>
    </div>
  );
}

/** "+ New lead": company and the person to reach, temperature, qualified, first comment. */
export function NewLeadButton({ pipeline = "demo" }: { pipeline?: "demo" | "rental" | "sales" }) {
  const [state, action, pending] = useActionState<NewLeadResult, FormData>(createLead, { status: "idle" });
  const form = useRef<HTMLFormElement>(null);
  const details = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (state.status === "done") form.current?.reset();
  }, [state]);

  const field = "h-10 rounded-md border border-line bg-white px-2.5 text-[15px] text-ink";
  return (
    <details ref={details} className="group relative">
      <summary className="list-none cursor-pointer h-11 px-5 inline-flex items-center rounded-lg bg-brand text-white text-sm font-semibold hover:bg-brand-dark">
        {pipeline === "rental" ? "+ New rental customer" : pipeline === "sales" ? "+ New sales deal" : "+ New lead"}
      </summary>
      <div className="absolute right-0 top-[52px] z-40 w-[min(640px,calc(100vw-32px))] bg-white border border-line rounded-xl shadow-xl p-5 flex flex-col gap-3">
        <div className="flex justify-between items-center">
          <h2 className="font-display text-lg font-semibold">{pipeline === "rental" ? "New rental customer" : pipeline === "sales" ? "New sales deal" : "New lead"}</h2>
          <button type="button" onClick={() => details.current?.removeAttribute("open")} className="text-sm text-muted hover:text-ink">Close</button>
        </div>
        <form ref={form} action={action} className="grid grid-cols-2 max-sm:grid-cols-1 gap-3">
          <input type="hidden" name="pipeline" value={pipeline} />
          <label className="flex flex-col gap-1 text-xs text-muted col-span-full">
            Company *
            <input name="company" required className={field} placeholder="e.g. Bay Cold Storage" />
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted">Contact name<input name="contact" className={field} /></label>
          <label className="flex flex-col gap-1 text-xs text-muted">Role<input name="role" className={field} placeholder="Fleet manager" /></label>
          <label className="flex flex-col gap-1 text-xs text-muted">Phone<input name="phone" type="tel" className={field} /></label>
          <label className="flex flex-col gap-1 text-xs text-muted">Email<input name="email" type="email" className={field} /></label>
          <label className="flex flex-col gap-1 text-xs text-muted">
            Company type
            <select name="type" defaultValue="" className={field}>
              <option value="">—</option>
              {COMPANY_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted">
            Company size
            <select name="size" defaultValue="" className={field}>
              <option value="">—</option>
              {COMPANY_SIZES.map((z) => <option key={z} value={z}>{z} employees</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted">City<input name="city" className={field} /></label>
          <label className="flex flex-col gap-1 text-xs text-muted">
            How they found us
            <select name="source" defaultValue="manual_import" className={field}>
              <option value="manual_import">Added by me</option>
              <option value="website_demo">Website demo request</option>
              <option value="instagram_ad">Instagram ad response</option>
              <option value="enr_ad">ENR ad</option>
              <option value="walk_up">Walk-up / jobsite</option>
              <option value="referral">Referral</option>
              <option value="dealer_network">Dealer network</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted">
            Category
            <select name="category" defaultValue="" className={field}>
              <option value="">—</option>
              {PROSPECT_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
          </label>
          <fieldset className="flex flex-col gap-1 text-xs text-muted">
            <legend className="mb-1">Temperature</legend>
            <div className="flex gap-1.5">
              {TEMPERATURES.map((t) => (
                <label key={t.id} className={`h-10 px-3.5 inline-flex items-center gap-1.5 rounded-full border border-line text-sm font-semibold text-ink cursor-pointer ${RADIO_STYLE[t.id]}`}>
                  <input type="radio" name="temperature" value={t.id} className="accent-[#16171A]" />
                  {t.label}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="flex flex-col gap-1 text-xs text-muted">
            Medium of contact
            <select name="medium" defaultValue="" className={field}>
              <option value="">—</option>
              {CONTACT_MEDIUMS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm col-span-full">
            <input type="checkbox" name="qualified" className="size-4 accent-[#1F7A4D]" /> Qualified
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted col-span-full">
            Comment
            <textarea name="comment" rows={3} className="rounded-md border border-line bg-white px-2.5 py-2 text-[15px] text-ink" placeholder="Where you found them, what they need, what's next" />
          </label>
          <div className="col-span-full flex flex-wrap items-center gap-3">
            <button disabled={pending} className="h-10 px-5 rounded-md bg-brand hover:bg-brand-dark text-white text-sm font-semibold disabled:opacity-60">
              {pending ? "Saving…" : "Add lead"}
            </button>
            {state.status === "error" && <span role="alert" className="text-sm text-quiet">{state.message}</span>}
            {state.status === "done" && (
              <span role="status" className="text-sm text-live">
                {state.message} · <Link href={`/accounts/${state.accountId}`} className="text-link underline">Open</Link>
              </span>
            )}
          </div>
        </form>
      </div>
    </details>
  );
}
