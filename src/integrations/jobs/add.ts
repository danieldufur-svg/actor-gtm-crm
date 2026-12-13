import { and, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { accounts, activities, jobPostings } from "@/db/schema";
import { displayName, nameKey } from "@/lib/business-name";
import { boardFromUrl, classifyJobTitle, isJobPostingType, jobTypeLabel, type JobPostingType } from "@/lib/job-postings";

export type JobPostingInput = {
  company: string;
  title: string;
  type?: string | null; // operator | gc; guessed from the title when empty
  city?: string | null;
  url?: string | null;
  board?: string | null;
  postedOn?: string | null; // YYYY-MM-DD
  notes?: string | null;
  /** Settings for a company this creates (ignored when the company already exists). */
  account?: { type?: "contractor" | "subcontractor" | "general_contractor" | "warehouse"; isSample?: boolean };
};

export type AddJobResult =
  | { status: "added"; accountId: string; accountCreated: boolean; type: JobPostingType }
  | { status: "duplicate"; accountId: string }
  | { status: "skipped"; reason: string };

/**
 * Log a job opening as a lead signal: find or create the company (source "Job opening",
 * stage Sourced), store the posting, and note it on the company's timeline.
 * Re-adding the same title for the same company is a no-op.
 */
export async function addJobPosting(db: Db, input: JobPostingInput): Promise<AddJobResult> {
  const company = input.company.trim();
  const title = input.title.trim();
  if (!company || !title) return { status: "skipped", reason: "company and job title are required" };
  const type = isJobPostingType(input.type) ? input.type : classifyJobTitle(title);
  if (!type) return { status: "skipped", reason: `can't tell if "${title}" is an operator or GC opening; pick a type` };

  const all = await db.select({ id: accounts.id, name: accounts.name }).from(accounts);
  let accountId = all.find((a) => nameKey(a.name) === nameKey(company))?.id;
  let accountCreated = false;
  if (!accountId) {
    const [a] = await db
      .insert(accounts)
      .values({
        name: displayName(company),
        type: input.account?.type ?? "contractor",
        isSample: input.account?.isSample ?? false,
        stage: "sourced",
        source: "job_posting",
        city: input.city?.trim() || null,
        outreachMedium: "job_application",
        nextStep: `Reach out via the ${type === "operator" ? "operator" : "superintendent/PM"} job posting`,
      })
      .returning({ id: accounts.id });
    accountId = a.id;
    accountCreated = true;
  }

  const dup = await db
    .select({ id: jobPostings.id })
    .from(jobPostings)
    .where(and(eq(jobPostings.accountId, accountId), eq(jobPostings.title, title)))
    .limit(1);
  if (dup.length) return { status: "duplicate", accountId };

  await db.insert(jobPostings).values({
    accountId,
    title,
    type,
    city: input.city?.trim() || null,
    url: input.url?.trim() || null,
    board: input.board?.trim() || boardFromUrl(input.url),
    postedOn: input.postedOn || null,
    notes: input.notes?.trim() || null,
  });
  await db.insert(activities).values({
    accountId,
    kind: "system",
    integration: "job_posting",
    summary: `${jobTypeLabel(type)}: "${title}"${input.city ? ` in ${input.city}` : ""}`,
  });
  return { status: "added", accountId, accountCreated, type };
}
