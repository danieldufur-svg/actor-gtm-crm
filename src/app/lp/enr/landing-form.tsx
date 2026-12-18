"use client";

import { useActionState } from "react";
import { submitEnrLanding, type LandingFormState } from "@/app/actions";

const input = "h-11 rounded-lg border border-line bg-white px-3 text-[16px] text-ink w-full";

export function LandingForm({ utm }: { utm: Record<string, string> }) {
  const [state, action, pending] = useActionState<LandingFormState, FormData>(submitEnrLanding, { status: "idle" });

  if (state.status === "done") {
    return (
      <div role="status" className="rounded-xl bg-live-soft text-live p-5 flex flex-col gap-1">
        <b className="text-lg">Thanks{state.name ? `, ${state.name.split(" ")[0]}` : ""}.</b>
        <span>We&apos;ll be in touch within one business day.</span>
        <span className="text-xs text-muted mt-2">Prototype: this request is now a lead in the CRM, tagged with the ENR ad it came from.</span>
      </div>
    );
  }
  return (
    <form action={action} className="grid grid-cols-2 max-sm:grid-cols-1 gap-3">
      {Object.entries(utm).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <div className="hidden" aria-hidden="true">
        <label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>
      <label className="flex flex-col gap-1 text-sm col-span-full">Your name *<input name="name" required autoComplete="name" className={input} /></label>
      <label className="flex flex-col gap-1 text-sm">Company<input name="company" autoComplete="organization" className={input} /></label>
      <label className="flex flex-col gap-1 text-sm">Role<input name="role" autoComplete="organization-title" placeholder="Owner, fleet manager…" className={input} /></label>
      <label className="flex flex-col gap-1 text-sm">Email<input name="email" type="email" autoComplete="email" className={input} /></label>
      <label className="flex flex-col gap-1 text-sm">Phone<input name="phone" type="tel" autoComplete="tel" className={input} /></label>
      <label className="flex flex-col gap-1 text-sm col-span-full">How many excavators and loaders do you run?<input name="fleet" type="number" min={0} max={10000} inputMode="numeric" className={input} /></label>
      <label className="flex flex-col gap-1 text-sm col-span-full">Anything we should know?<textarea name="message" rows={3} className="rounded-lg border border-line bg-white px-3 py-2 text-[16px] text-ink" /></label>
      <p className="col-span-full text-xs text-muted">An email or phone number is required so we can reply.</p>
      <div className="col-span-full flex items-center gap-3">
        <button disabled={pending} className="h-12 px-6 rounded-lg bg-brand hover:bg-brand-dark text-white font-semibold disabled:opacity-60">{pending ? "Sending…" : "Request a demo"}</button>
        {state.status === "error" && <span role="alert" className="text-sm text-quiet">{state.message}</span>}
      </div>
    </form>
  );
}
