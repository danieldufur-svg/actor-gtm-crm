import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { LandingForm } from "./landing-form";

export const metadata: Metadata = {
  title: "Autonomy for the machines you already own (prototype landing page)",
  robots: { index: false, follow: false },
};

type SearchParams = Promise<Record<string, string | undefined>>;

const POINTS = [
  { title: "Fits the fleet you have", body: "Hardware goes on your existing excavators and loaders. No new machines to buy." },
  { title: "Know what every machine did", body: "Hours worked by task, location, fuel and faults, and safety flags, from your phone." },
  { title: "Start with one machine", body: "Pilot on a single excavator on a real jobsite, then decide." },
];

export default function EnrLandingPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="min-h-screen bg-[#111214] text-white">
      <p role="note" className="bg-amber text-ink text-[13px] px-4 py-2 text-center">
        Prototype landing page for a proposed ENR ad campaign. Not published by or affiliated with Actor; submissions go
        to this demo CRM. <Link href="/?source=enr_ad" className="underline font-semibold">Back to the CRM</Link>
      </p>

      <div className="max-w-[1180px] mx-auto px-6 py-14 grid grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] max-lg:grid-cols-1 gap-12 items-start">
        <section className="flex flex-col gap-7">
          <span className="text-sm text-[#C9CBD0]">For contractors, fleet owners and dealers in the Bay Area</span>
          <h1 className="font-display text-[46px] max-sm:text-[34px] leading-[1.05] font-semibold">
            Autonomy for the excavators and loaders you already own.
          </h1>
          <p className="text-lg text-[#C9CBD0] max-w-[560px]">
            Machine intelligence that learns from your best operators and reports on every machine, starting with one
            pilot on your own jobsite.
          </p>
          <ul className="grid gap-4 max-w-[560px]">
            {POINTS.map((p) => (
              <li key={p.title} className="flex gap-4">
                <span className="mt-1.5 size-2.5 rounded-sm bg-amber shrink-0" aria-hidden="true" />
                <span>
                  <b className="block text-[17px]">{p.title}</b>
                  <span className="text-[#C9CBD0]">{p.body}</span>
                </span>
              </li>
            ))}
          </ul>
          <div className="rounded-xl border border-[#2C2F33] bg-[#1A1C1F] p-5 max-w-[560px]">
            <span className="text-xs text-[#9A9DA4]">What a pilot report looks like (sample)</span>
            <div className="mt-3 grid grid-cols-4 gap-3 font-mono">
              {[["Work", "38.1 h"], ["Idle", "6.9 h"], ["Travel", "1.5 h"], ["Safety flags", "17"]].map(([k, v]) => (
                <div key={k} className="flex flex-col"><span className="text-[11px] text-[#9A9DA4] font-sans">{k}</span><span className="text-xl">{v}</span></div>
              ))}
            </div>
            <div className="mt-3 flex h-2.5 rounded overflow-hidden" aria-hidden="true">
              <div className="bg-white" style={{ flex: 24 }} /><div className="bg-amber" style={{ flex: 9 }} /><div className="bg-[#7C8BA8]" style={{ flex: 5 }} /><div className="bg-[#3a3d42]" style={{ flex: 8 }} />
            </div>
          </div>
        </section>

        <section className="bg-white text-ink rounded-2xl p-7 shadow-2xl flex flex-col gap-4" aria-labelledby="form-title">
          <h2 id="form-title" className="font-display text-2xl font-semibold">Request a demo</h2>
          <p className="text-sm text-muted">Tell us about your fleet. We reply within one business day.</p>
          <Suspense fallback={<p className="text-sm text-muted">Loading form…</p>}>
            <FormWithCampaign searchParams={searchParams} />
          </Suspense>
        </section>
      </div>
    </div>
  );
}

async function FormWithCampaign({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const sp = await searchParams;
  const pick = (k: string) => (sp[k] ?? "").toString().slice(0, 100);
  return (
    <LandingForm
      utm={{ utm_source: pick("utm_source") || "enr", utm_medium: pick("utm_medium"), utm_campaign: pick("utm_campaign"), utm_content: pick("utm_content") }}
    />
  );
}
