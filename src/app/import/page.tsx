import { ImportForm } from "./import-form";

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
    </>
  );
}
