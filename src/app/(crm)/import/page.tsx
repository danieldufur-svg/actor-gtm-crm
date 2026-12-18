import { ImportForm } from "./import-form";
import Link from "next/link";
import { INBOUND_CHANNELS } from "@/lib/inbound";

import { landingPageEnabled } from "@/lib/session";
import { removeSamplesAction } from "@/app/actions";
import { SyncButton } from "@/components/sync-button";

const ENR_LINK = "/lp/enr?utm_source=enr&utm_medium=display&utm_campaign=dec-newsletter&utm_content=excavator-video";

export default function ImportPage() {
  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="font-display text-3xl font-semibold">Import leads</h1>
        <span className="text-sm text-muted max-w-[720px]">
          Upload your lead spreadsheet from Excel or Google Sheets. Companies already in the CRM are skipped, so you can
          keep one sheet, add rows to it, and upload it again.
        </span>
      </header>

      <section className="bg-white border border-line rounded-[10px] px-5 py-4 flex flex-col gap-3 max-w-[860px]">
        <h2 className="font-display text-[17px] font-semibold">1. Start from the template</h2>
        <p className="text-sm text-muted">
          One row per company. Only <b className="text-ink">Company</b> is required. Column names can be loose
          (&ldquo;Company Name&rdquo;, &ldquo;Cell&rdquo;, &ldquo;CSLB #&rdquo; all work).
        </p>
        <a href="/lead-template.csv" download className="self-start h-10 px-4 inline-flex items-center rounded-md border border-line bg-white text-sm font-semibold hover:bg-ground">
          Download template (.csv, opens in Excel)
        </a>
        <ul className="text-[13px] text-muted list-disc pl-5 flex flex-col gap-0.5">
          <li><b className="text-ink">Category</b>: Warehouses (more can be added)</li>
          <li><b className="text-ink">Medium of contact</b>: Cold email, Cold call, Gift basket, Via job posting</li>
          <li><b className="text-ink">Type</b>: Contractor, Dealer, Fleet owner, Fleet renter</li>
          <li><b className="text-ink">Contact, Role, Phone, Email</b>: the person to reach; they appear on the company&apos;s page</li>
        </ul>
      </section>

      <section className="bg-white border border-line rounded-[10px] px-5 py-4 flex flex-col gap-3 max-w-[860px]">
        <h2 className="font-display text-[17px] font-semibold">2. Upload it</h2>
        <ImportForm />
      </section>

      <div className="flex flex-col gap-1 max-w-[860px] mt-2">
        <h2 className="font-display text-xl font-semibold">Inbound leads</h2>
        <p className="text-sm text-muted">
          People who came to Actor. Upload the export as it comes; the columns are recognised automatically. If the
          form didn&apos;t ask for a company, the lead is named after their email&apos;s company domain, or the person.
        </p>
      </div>
      {INBOUND_CHANNELS.map((c) => (
        <section key={c.id} className="bg-white border border-line rounded-[10px] px-5 py-4 flex flex-col gap-3 max-w-[860px]">
          <div className="flex flex-wrap justify-between gap-2 items-baseline">
            <h3 className="font-display text-[17px] font-semibold">{c.label}</h3>
            <span className="text-xs text-muted">
              Arrives <b className="text-ink">{c.temperature === "hot" ? "Hot" : "Warm"}</b> · next step: {c.nextStep.toLowerCase()}
            </span>
          </div>
          <p className="text-[13px] text-muted">{c.howTo}</p>
          <ImportForm channel={c.id} label={`Import ${c.short.toLowerCase()} leads`} />
        </section>
      ))}

      <section className="bg-white border border-line rounded-[10px] px-5 py-4 flex flex-col gap-3 max-w-[860px]">
        <div className="flex flex-wrap justify-between gap-2 items-baseline">
          <h3 className="font-display text-[17px] font-semibold">ENR ads → landing page</h3>
          <span className="text-xs text-muted">Arrives <b className="text-ink">Hot</b> · no upload needed</span>
        </div>
        <p className="text-[13px] text-muted">
          Ads on enr.com (Engineering News-Record) link to a landing page. Each demo request on it becomes a lead
          straight away, with the person as a contact, their message as a comment, and the campaign and ad it came from
          on the timeline. The ad link carries those tags:
        </p>
        <code className="text-[12px] bg-ground rounded px-2 py-1.5 break-all">{ENR_LINK}</code>
        <div className="flex flex-wrap gap-3 items-center">
          {landingPageEnabled() ? (
          <Link href={ENR_LINK} className="h-10 px-4 inline-flex items-center rounded-md bg-brand hover:bg-brand-dark text-white text-sm font-semibold">
            Open the landing page
          </Link>
          ) : (
            <span className="text-sm text-muted">Landing page is off while the CRM has no password.</span>
          )}
          <Link href="/?source=enr_ad" className="text-link hover:underline text-sm">See ENR leads on the pipeline →</Link>
        </div>
        <p className="text-xs text-[#7A5600] bg-amber-soft rounded px-2 py-1.5">
          Prototype: the page sits behind the app password and is labelled as not affiliated with Actor. Going live means
          Actor hosting it on its own domain and buying the ENR placement.
        </p>
      </section>

      <section className="bg-white border border-line rounded-[10px] px-5 py-4 flex flex-col gap-3 max-w-[860px]" aria-label="Sample data">
        <h3 className="font-display text-[17px] font-semibold">Sample data</h3>
        <p className="text-[13px] text-muted">
          Companies marked <b>Sample</b> are made up, there to show how the CRM works. Remove them once your real leads are
          in. Only rows marked Sample are deleted; your own leads are never touched, and samples don&apos;t come back on the next deploy.
        </p>
        <div className="flex flex-wrap gap-3">
          <form action={removeSamplesAction}>
            <input type="hidden" name="pipeline" value="demo" />
            <SyncButton label="Remove sample companies from the Demos pipeline" pendingLabel="Removing…" />
          </form>
          <form action={removeSamplesAction}>
            <input type="hidden" name="pipeline" value="rental" />
            <SyncButton label="Remove sample companies from the Machine rental pipeline" pendingLabel="Removing…" />
          </form>
        </div>
      </section>
    </>
  );
}
