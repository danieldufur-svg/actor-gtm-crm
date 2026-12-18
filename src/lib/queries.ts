import "server-only";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { Stage } from "@/db/schema";
import { dealQuietDays, effectiveStage, funnelCounts, isQuiet, isStreaming, machinesFor, STAGE_ORDER } from "./pipeline";
import { pipelineStageOf, rentalQuietDays, RENTAL_STAGE_IDS, salesQuietDays, stagesFor, type PipelineId } from "./rentals";
import { facetCounts, FILTER_KEYS, hotFirst, matchesFilter, type CardFilter, type FilterKey } from "./filters";
import { fitSummary, toQualification, type FitSummary } from "./qualification";
import { OUTREACH_KIND_IDS, summarizeCalls, type CallSummary, type ReachStatus } from "./calls";

const { accounts, machines, deployments, permits, licenses, syncRuns } = schema;

export type PipelineCard = {
  id: string;
  name: string;
  type: string;
  source: string;
  city: string | null;
  score: number | null;
  fleetSize: number | null;
  nextStep: string | null;
  category: string | null;
  outreachMedium: string | null;
  isSample: boolean;
  /** Demo pipeline: sourced…live. Rental pipeline: inquiry…returned. */
  stage: string;
  streaming: number;
  quiet: number;
  dataHours7d: number;
  machines: number;
  quietDays: number | null;
  movable: boolean;
  temperature: string | null;
  /** Fit tag (good / fine / poor); `fit` below is the qualification checklist score. */
  fitTag: string | null;
  qualified: boolean;
  latestComment: string | null;
  lastContacted: { at: Date; kind: string; contactName: string | null } | null;
  companySize: string | null;
  fit: FitSummary;
};

export type MachineHealth = {
  id: string;
  label: string;
  account: string;
  lastHeartbeatAt: Date | null;
  quiet: boolean;
};

export type PipelineFilter = CardFilter;

export async function getPipeline(now = new Date(), filter: PipelineFilter = {}, pipeline: PipelineId = "demo") {
  const db = await getDb();
  const [accts, machs, deps, permitRows, touches, comments, outreach] = await Promise.all([
    db.select().from(accounts).orderBy(desc(accounts.score)),
    db.select().from(machines),
    db.select().from(deployments),
    db
      .select({ p: permits, classes: licenses.classifications, accountName: accounts.name })
      .from(permits)
      .leftJoin(licenses, eq(licenses.licenseNumber, permits.contractorLicense))
      .leftJoin(accounts, eq(accounts.id, permits.accountId))
      .where(inArray(permits.tier, ["lead", "watch"]))
      .orderBy(desc(permits.score), desc(permits.issuedOn))
      .limit(12),
    // Last real touch per account: anything you did, not system bookkeeping like imports or stage moves.
    db
      .select({ accountId: schema.activities.accountId, at: sql<Date>`max(${schema.activities.occurredAt})` })
      .from(schema.activities)
      .where(sql`${schema.activities.kind} <> 'system'`)
      .groupBy(schema.activities.accountId),
    db
      .selectDistinctOn([schema.activities.accountId], { accountId: schema.activities.accountId, summary: schema.activities.summary })
      .from(schema.activities)
      .where(and(eq(schema.activities.kind, "note"), eq(schema.activities.integration, "comment")))
      .orderBy(schema.activities.accountId, desc(schema.activities.occurredAt)),
    lastContactedByAccount(db),
  ]);
  const latestComment = new Map(comments.map((c) => [c.accountId, c.summary]));
  const lastTouch = new Map(touches.map((t) => [t.accountId, new Date(t.at)]));
  const machineCount = new Map<string, number>();
  for (const m of machs) machineCount.set(m.accountId, (machineCount.get(m.accountId) ?? 0) + 1);

  const machineById = new Map(machs.map((m) => [m.id, m]));
  const depsByAccount = new Map<string, typeof deps>();
  for (const d of deps) {
    const m = machineById.get(d.machineId);
    if (!m) continue;
    depsByAccount.set(m.accountId, [...(depsByAccount.get(m.accountId) ?? []), d]);
  }

  const rental = pipeline !== "demo"; // rental and sales keep their own stage lists
  const allCards: PipelineCard[] = accts.filter((a) => a.pipeline === pipeline).map((a) => {
    const ds = depsByAccount.get(a.id) ?? [];
    const stage = rental ? pipelineStageOf(a) : effectiveStage(a.stage, ds, now);
    const touched = lastTouch.get(a.id) ?? a.createdAt;
    return {
      id: a.id,
      name: a.name,
      type: a.type,
      source: a.source,
      city: a.city,
      score: a.score,
      fleetSize: a.fleetSize,
      nextStep: a.nextStep,
      category: a.category,
      outreachMedium: a.outreachMedium,
      isSample: a.isSample,
      stage,
      streaming: ds.filter((d) => isStreaming(d, now)).length,
      quiet: ds.filter((d) => isQuiet(d, now)).length,
      dataHours7d: ds.reduce((sum, d) => sum + d.dataHours7d, 0),
      machines: machinesFor(a.fleetSize, machineCount.get(a.id) ?? 0),
      quietDays: pipeline === "rental" ? rentalQuietDays(stage, touched, now) : pipeline === "sales" ? salesQuietDays(stage, touched, now) : dealQuietDays(stage as Stage, touched, now),
      movable: rental || ds.length === 0,
      temperature: a.temperature,
      fitTag: a.fit,
      qualified: a.qualified,
      latestComment: latestComment.get(a.id) ?? null,
      lastContacted: outreach.get(a.id) ?? null,
      companySize: a.companySize,
      fit: fitSummary(toQualification(a.qualification)),
    };
  });

  const mediumCounts = Object.fromEntries(
    ["cold_email", "cold_call", "gift_basket", "job_application"].map((m) => [m, allCards.filter((c) => c.outreachMedium === m).length]),
  ) as Record<string, number>;
  const cards = hotFirst(allCards.filter((c) => matchesFilter(c, filter)));
  const facets = Object.fromEntries(FILTER_KEYS.map((k) => [k, facetCounts(allCards, filter, k)])) as Record<FilterKey, Record<string, number>>;

  const byStage = Object.fromEntries(
    STAGE_ORDER.map((s) => [s, cards.filter((c) => c.stage === s)]),
  ) as Record<Stage, PipelineCard[]>;
  const rentalCounts = Object.fromEntries((pipeline === "demo" ? RENTAL_STAGE_IDS : stagesFor(pipeline).map((s) => s.id)).map((s) => [s, cards.filter((c) => c.stage === s).length])) as Record<string, number>;

  const accountName = new Map(accts.map((a) => [a.id, a.name]));
  const health: MachineHealth[] = deps
    .filter((d) => d.lastHeartbeatAt)
    .map((d) => {
      const m = machineById.get(d.machineId)!;
      return {
        id: d.id,
        label: `${m.make} ${m.model}`,
        account: accountName.get(m.accountId) ?? "",
        lastHeartbeatAt: d.lastHeartbeatAt,
        quiet: isQuiet(d, now),
      };
    })
    .sort((a, b) => Number(b.quiet) - Number(a.quiet));

  return {
    byStage,
    cards,
    rentalCounts,
    funnel: funnelCounts(rental ? [] : cards.map((c) => c.stage as Stage)),
    kpis: {
      liveMachines: deps.filter((d) => isStreaming(d, now)).length,
      quietMachines: deps.filter((d) => isQuiet(d, now)).length,
      dataHours7d: deps.reduce((s, d) => s + d.dataHours7d, 0),
      fromPermits: cards.filter((c) => c.source === "permit").length,
    },
    health,
    permits: permitRows.map((r) => ({ ...r.p, classes: r.classes ?? [], accountName: r.accountName })),
    hasSample: accts.some((a) => a.isSample && a.pipeline === pipeline),
    mediumCounts,
    facets,
    totalCount: allCards.length,
    shownCount: cards.length,
  };
}

export type IntegrationStatus = { name: string; status: "live" | "mock" | "error" | "planned"; detail: string; href?: string };

export async function getIntegrationStatus(): Promise<IntegrationStatus[]> {
  const db = await getDb();
  const lastRun = async (integration: string) =>
    (await db.select().from(syncRuns).where(eq(syncRuns.integration, integration)).orderBy(desc(syncRuns.startedAt)).limit(1))[0];
  const [jobsFeedRun, permitsRun, cslbRun, phoneRun, webRun, igRun, enrRun, enrTopRun, autoRun, [{ n: waiting }], [{ n: enrLeads }], [{ n: licenseCount }], [{ n: permitCount }]] = await Promise.all([
    lastRun("jobs_feed"),
    lastRun("permits"),
    lastRun("cslb"),
    lastRun("phone"),
    lastRun("website_demo"),
    lastRun("instagram_ad"),
    lastRun("enr_ad"),
    lastRun("enr_top_400"),
    lastRun("automations"),
    db.select({ n: sql<number>`count(*)::int` }).from(schema.emailDrafts).where(eq(schema.emailDrafts.status, "draft")),
    db.select({ n: sql<number>`count(*)::int` }).from(accounts).where(eq(accounts.source, "enr_ad")),
    db.select({ n: sql<number>`count(*)::int` }).from(licenses),
    db.select({ n: sql<number>`count(*)::int` }).from(permits).where(and(eq(permits.tier, "lead"))),
  ]);
  const time = (d?: Date | null) =>
    d ? d.toLocaleString("en-US", { timeZone: "America/Los_Angeles", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "never";

  return [
    { name: "Spreadsheet import", status: "live", detail: "Import leads page" },
    {
      name: "City permits",
      status: !permitsRun ? "planned" : !permitsRun.ok ? "error" : permitsRun.mode === "mock" ? "mock" : "live",
      detail: permitsRun ? `${time(permitsRun.finishedAt)} · ${permitCount} leads` : "not synced",
    },
    {
      name: "Equipment operator jobs",
      status: !jobsFeedRun ? "planned" : !jobsFeedRun.ok ? "error" : jobsFeedRun.mode === "mock" ? "mock" : "live",
      detail: jobsFeedRun ? `jobs feed · ${time(jobsFeedRun.finishedAt)}` : "jobs feed · not synced",
    },
    {
      name: "CSLB licenses",
      status: licenseCount > 0 ? "live" : "planned",
      detail: licenseCount > 0 ? `${licenseCount.toLocaleString()} on file · ${time(cslbRun?.finishedAt)}` : "import a list",
    },
    {
      name: "Website demo requests",
      status: webRun ? "live" : "planned",
      detail: webRun ? `${webRun.stats.created ?? 0} new · ${time(webRun.finishedAt)}` : "spreadsheet upload",
    },
    {
      name: "Instagram ad responses",
      status: igRun ? "live" : "planned",
      detail: igRun ? `${igRun.stats.created ?? 0} new · ${time(igRun.finishedAt)}` : "Meta leads export",
    },
    {
      name: "ENR ads → landing page",
      status: "mock",
      detail: enrRun ? `${enrLeads} leads · last ${time(enrRun.finishedAt)}` : "prototype page ready",
    },
    {
      name: "ENR Top 400",
      status: enrTopRun ? "live" : "planned",
      detail: enrTopRun ? `${enrTopRun.stats.kept ?? 0} petroleum + data center firms · ${time(enrTopRun.finishedAt)}` : "upload the list",
      href: "/enr",
    },
    {
      name: "Phone contacts",
      status: phoneRun ? "live" : "planned",
      detail: phoneRun ? `${phoneRun.stats.contactsAdded ?? 0} added · ${time(phoneRun.finishedAt)}` : "vCard import",
    },
    {
      name: "Email automations",
      status: autoRun ? "live" : "planned",
      detail: autoRun ? `${waiting} in Outbox · ${time(autoRun.finishedAt)}` : "Automations page",
      href: "/outbox",
    },
    { name: "Twilio SMS", status: "planned", detail: "" },
    { name: "Cal.com", status: "planned", detail: "" },
    { name: "Dropbox Sign", status: "planned", detail: "" },
    { name: "Telematics (AEMP)", status: "mock", detail: "" },
    { name: "Slack alerts", status: "planned", detail: "" },
  ];
}

export type ContactRow = {
  id: string;
  name: string;
  role: string | null;
  phone: string | null;
  email: string | null;
  accountId: string;
  accountName: string;
  stage: string;
  category: string | null;
  isSample: boolean;
  calls: CallSummary;
  history: { at: Date; outcome: string | null; summary: string; kind: string }[];
};

export type ContactFilter = { q?: string; status?: "not_called" | "called"; outcome?: string };

async function loadContactRows(accountId?: string) {
  const db = await getDb();
  const [rows, callRows] = await Promise.all([
    db
      .select({ c: schema.contacts, accountName: accounts.name, stage: accounts.stage, category: accounts.category, isSample: accounts.isSample })
      .from(schema.contacts)
      .innerJoin(accounts, eq(accounts.id, schema.contacts.accountId))
      .where(accountId ? eq(schema.contacts.accountId, accountId) : undefined)
      .orderBy(accounts.name, schema.contacts.name),
    db
      .select({
        contactId: schema.activities.contactId,
        occurredAt: schema.activities.occurredAt,
        outcome: schema.activities.outcome,
        summary: schema.activities.summary,
        kind: schema.activities.kind,
      })
      .from(schema.activities)
      .where(
        accountId
          ? and(inArray(schema.activities.kind, OUTREACH_KIND_IDS), eq(schema.activities.accountId, accountId))
          : inArray(schema.activities.kind, OUTREACH_KIND_IDS),
      )
      .orderBy(desc(schema.activities.occurredAt)),
  ]);

  const callsBy = new Map<string, typeof callRows>();
  for (const c of callRows) if (c.contactId) callsBy.set(c.contactId, [...(callsBy.get(c.contactId) ?? []), c]);

  const all: ContactRow[] = rows.map((r) => {
    const calls = callsBy.get(r.c.id) ?? [];
    return {
      id: r.c.id,
      name: r.c.name,
      role: r.c.role,
      phone: r.c.phone,
      email: r.c.email,
      accountId: r.c.accountId,
      accountName: r.accountName,
      stage: r.stage,
      category: r.category,
      isSample: r.isSample,
      calls: summarizeCalls(calls),
      history: calls.slice(0, 5).map((c) => ({ at: c.occurredAt, outcome: c.outcome, summary: c.summary, kind: c.kind })),
    };
  });
  return { all, rows, callRows };
}

/** Not contacted first, then whoever you reached out to longest ago: a call queue. */
const queueOrder = (a: ContactRow, b: ContactRow) => (a.calls.lastAt?.getTime() ?? 0) - (b.calls.lastAt?.getTime() ?? 0);

export async function getContacts(filter: ContactFilter = {}) {
  const { all, rows, callRows } = await loadContactRows();

  const q = filter.q?.trim().toLowerCase();
  const list = all.filter(
    (c) =>
      (!q || [c.name, c.accountName, c.phone ?? "", c.email ?? "", c.role ?? ""].some((v) => v.toLowerCase().includes(q))) &&
      (!filter.status || c.calls.status === filter.status) &&
      (!filter.outcome || c.calls.lastOutcome === filter.outcome),
  );
  list.sort(queueOrder);

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return {
    contacts: list,
    counts: {
      all: all.length,
      notCalled: all.filter((c) => c.calls.status === "not_called").length,
      called: all.filter((c) => c.calls.status === "called").length,
      callsToday: callRows.filter((c) => c.occurredAt >= today).length,
    },
    accountNames: [...new Set(rows.map((r) => r.accountName))].sort(),
  };
}

export async function getRecentCalls(limit = 8) {
  const db = await getDb();
  return db
    .select({
      id: schema.activities.id,
      at: schema.activities.occurredAt,
      outcome: schema.activities.outcome,
      summary: schema.activities.summary,
      kind: schema.activities.kind,
      contactName: schema.contacts.name,
      accountId: accounts.id,
      accountName: accounts.name,
    })
    .from(schema.activities)
    .leftJoin(schema.contacts, eq(schema.contacts.id, schema.activities.contactId))
    .innerJoin(accounts, eq(accounts.id, schema.activities.accountId))
    .where(inArray(schema.activities.kind, OUTREACH_KIND_IDS))
    .orderBy(desc(schema.activities.occurredAt))
    .limit(limit);
}

export function reachCounts(list: { calls: CallSummary }[]): Record<ReachStatus, number> {
  return {
    not_contacted: list.filter((c) => c.calls.reach === "not_contacted").length,
    reached_out: list.filter((c) => c.calls.reach === "reached_out").length,
    talked: list.filter((c) => c.calls.reach === "talked").length,
  };
}

/** One company: its people and whether each has been reached, its timeline and its permits. */
export async function getAccountDetail(id: string, now = new Date()) {
  const db = await getDb();
  const [account] = await db.select().from(accounts).where(eq(accounts.id, id)).limit(1);
  if (!account) return null;
  const [{ all }, timeline, permitRows, machs, comments] = await Promise.all([
    loadContactRows(id),
    db
      .select({
        id: schema.activities.id,
        at: schema.activities.occurredAt,
        kind: schema.activities.kind,
        outcome: schema.activities.outcome,
        summary: schema.activities.summary,
        contactName: schema.contacts.name,
      })
      .from(schema.activities)
      .leftJoin(schema.contacts, eq(schema.contacts.id, schema.activities.contactId))
      .where(eq(schema.activities.accountId, id))
      .orderBy(desc(schema.activities.occurredAt))
      .limit(25),
    db.select().from(permits).where(eq(permits.accountId, id)).orderBy(desc(permits.score)).limit(10),
    db.select().from(machines).where(eq(machines.accountId, id)),
    db
      .select({ id: schema.activities.id, at: schema.activities.occurredAt, text: schema.activities.summary })
      .from(schema.activities)
      .where(and(eq(schema.activities.accountId, id), eq(schema.activities.kind, "note")))
      .orderBy(desc(schema.activities.occurredAt))
      .limit(50),
  ]);
  const deps = machs.length
    ? await db.select().from(deployments).where(inArray(deployments.machineId, machs.map((m) => m.id)))
    : [];
  const lastContacted = (await lastContactedByAccount(db, id)).get(id) ?? null;
  const contactList = [...all].sort(queueOrder);
  return {
    account: { ...account, stage: effectiveStage(account.stage, deps, now) },
    contacts: contactList,
    reach: reachCounts(contactList),
    timeline: timeline.filter((t) => t.kind !== "note"), // comments get their own section
    comments,
    lastContacted,
    permits: permitRows,
    machines: machs.map((m) => ({ ...m, deployment: deps.find((d) => d.machineId === m.id) ?? null })),
  };
}

/** Company list with how many of each company's people you have reached. */
export async function getAccounts(q?: string) {
  const db = await getDb();
  const [accts, { all }, contacted] = await Promise.all([db.select().from(accounts).orderBy(accounts.name), loadContactRows(), lastContactedByAccount(db)]);
  const byAccount = new Map<string, ContactRow[]>();
  for (const c of all) byAccount.set(c.accountId, [...(byAccount.get(c.accountId) ?? []), c]);
  const needle = q?.trim().toLowerCase();
  return hotFirst(accts)
    .filter((a) => !needle || [a.name, a.city ?? ""].some((v) => v.toLowerCase().includes(needle)))
    .map((a) => {
      const people = byAccount.get(a.id) ?? [];
      const last = contacted.get(a.id) ?? null;
      return { ...a, contactCount: people.length, reach: reachCounts(people), lastTouch: last?.at ?? null, lastContacted: last };
    });
}

/** Job openings with each company's outreach status, newest first. */
export async function getJobPostings(type?: string) {
  const db = await getDb();
  const [posts, { all }] = await Promise.all([
    db
      .select({ p: schema.jobPostings, accountName: accounts.name, stage: accounts.stage })
      .from(schema.jobPostings)
      .innerJoin(accounts, eq(accounts.id, schema.jobPostings.accountId))
      .where(type ? eq(schema.jobPostings.type, type) : undefined)
      .orderBy(desc(schema.jobPostings.createdAt)),
    loadContactRows(),
  ]);
  const people = new Map<string, ContactRow[]>();
  for (const c of all) people.set(c.accountId, [...(people.get(c.accountId) ?? []), c]);
  const counts = await db
    .select({ type: schema.jobPostings.type, n: sql<number>`count(*)::int` })
    .from(schema.jobPostings)
    .groupBy(schema.jobPostings.type);
  return {
    postings: posts.map((r) => {
      const ps = people.get(r.p.accountId) ?? [];
      return { ...r.p, accountName: r.accountName, stage: r.stage, contactCount: ps.length, reach: reachCounts(ps) };
    }),
    counts: Object.fromEntries(counts.map((c) => [c.type, c.n])) as Record<string, number>,
  };
}

/**
 * The most recent outreach (call, cold email, gift basket, via job posting) per company, with who
 * it was to. "Last contacted" means you reached out; comments and stage moves don't count.
 */
export async function lastContactedByAccount(db: Awaited<ReturnType<typeof getDb>>, accountId?: string) {
  const rows = await db
    .selectDistinctOn([schema.activities.accountId], {
      accountId: schema.activities.accountId,
      at: schema.activities.occurredAt,
      kind: schema.activities.kind,
      contactName: schema.contacts.name,
    })
    .from(schema.activities)
    .leftJoin(schema.contacts, eq(schema.contacts.id, schema.activities.contactId))
    .where(
      accountId
        ? and(inArray(schema.activities.kind, OUTREACH_KIND_IDS), eq(schema.activities.accountId, accountId))
        : inArray(schema.activities.kind, OUTREACH_KIND_IDS),
    )
    .orderBy(schema.activities.accountId, desc(schema.activities.occurredAt));
  return new Map(rows.map((r) => [r.accountId, { at: r.at, kind: r.kind as string, contactName: r.contactName }]));
}

/** Everything the Analytics page shows. Current numbers are real; trends fall back to labelled mock history. */
export async function getAnalytics(now = new Date()) {
  const { anchorTo, channelFunnel, connectRate, mockHistory, weeklyCounts, MIN_REAL_TOUCHES } = await import("./analytics");
  const { TALKED } = await import("./calls");
  const db = await getDb();
  const since = new Date(now.getTime() - 8 * 7 * 24 * 60 * 60 * 1000);
  const [demo, rental, touches] = await Promise.all([
    getPipeline(now, {}, "demo"),
    getPipeline(now, {}, "rental"),
    db
      .select({ at: schema.activities.occurredAt, outcome: schema.activities.outcome })
      .from(schema.activities)
      .where(and(inArray(schema.activities.kind, OUTREACH_KIND_IDS), sql`${schema.activities.occurredAt} >= ${since}`)),
  ]);
  const base = mockHistory(now);
  // Mock trends end on today's real numbers, so the charts never contradict the tiles above them.
  const mock = { ...base, liveMachines: anchorTo(base.liveMachines, demo.kpis.liveMachines), dataHours: anchorTo(base.dataHours, demo.kpis.dataHours7d) };
  const realOutreach = touches.length >= MIN_REAL_TOUCHES;
  const c = demo.cards;
  const machinesAt = (stages: string[]) => c.filter((x) => stages.includes(x.stage)).reduce((n, x) => n + x.machines, 0);
  const r = rental.cards;
  return {
    funnel: demo.funnel,
    leads: c.length,
    channels: channelFunnel(c),
    machinesInPlay: machinesAt(["site_visit", "closed"]),
    machinesInstalled: machinesAt(["installed", "live"]),
    liveMachines: demo.kpis.liveMachines,
    quietMachines: demo.kpis.quietMachines,
    dataHours7d: demo.kpis.dataHours7d,
    hot: c.filter((x) => x.temperature === "hot").length,
    qualified: c.filter((x) => x.qualified).length,
    quietDeals: c.filter((x) => x.quietDays).length,
    outreach: realOutreach ? weeklyCounts(touches.map((t) => new Date(t.at)), now, 8) : mock.outreach.slice(-8),
    outreachIsMock: !realOutreach,
    connectRate: realOutreach ? connectRate(touches.map((t) => t.outcome), TALKED) : mock.connectRate,
    mock,
    rentals: {
      total: r.length,
      counts: rental.rentalCounts,
      machinesOut: r.filter((x) => x.stage === "on_rent").reduce((n, x) => n + x.machines, 0),
      booked: r.filter((x) => ["booked", "on_rent", "returned"].includes(x.stage)).length,
    },
  };
}

export async function getEnrFirms() {
  const db = await getDb();
  const { enrFirms } = schema;
  return db
    .select({ f: enrFirms, stage: accounts.stage, accountName: accounts.name, category: accounts.category, pipeline: accounts.pipeline, salesStage: accounts.salesStage })
    .from(enrFirms)
    .leftJoin(accounts, eq(enrFirms.accountId, accounts.id))
    .orderBy(enrFirms.rank);
}

export async function getOutbox(status: "draft" | "sent" | "skipped" = "draft") {
  const db = await getDb();
  const { emailDrafts, contacts } = schema;
  const rows = await db
    .select({ d: emailDrafts, accountName: accounts.name, pipeline: accounts.pipeline, contactName: contacts.name })
    .from(emailDrafts)
    .innerJoin(accounts, eq(emailDrafts.accountId, accounts.id))
    .leftJoin(contacts, eq(emailDrafts.contactId, contacts.id))
    .where(eq(emailDrafts.status, status))
    .orderBy(desc(emailDrafts.createdAt))
    .limit(300);
  const counts = await db.select({ status: emailDrafts.status, n: sql<number>`count(*)::int` }).from(emailDrafts).groupBy(emailDrafts.status);
  return { rows, counts: Object.fromEntries(counts.map((c) => [c.status, c.n])) as Record<string, number> };
}

export async function getAutomationsOverview() {
  const db = await getDb();
  const { emailDrafts } = schema;
  const { getAutomationSettings } = await import("@/integrations/automations/run");
  const [settings, byRule, [lastRun]] = await Promise.all([
    getAutomationSettings(db),
    db.select({ rule: emailDrafts.rule, status: emailDrafts.status, n: sql<number>`count(*)::int` }).from(emailDrafts).groupBy(emailDrafts.rule, emailDrafts.status),
    db.select().from(syncRuns).where(eq(syncRuns.integration, "automations")).orderBy(desc(syncRuns.startedAt)).limit(1),
  ]);
  const counts: Record<string, Record<string, number>> = {};
  for (const r of byRule) counts[r.rule] = { ...(counts[r.rule] ?? {}), [r.status]: r.n };
  return { settings, counts, lastRun: lastRun ?? null };
}

export async function getEnrichTable(pipeline?: string) {
  const db = await getDb();
  const { enrichments } = schema;
  const [accts, values] = await Promise.all([
    db.select({ id: accounts.id, name: accounts.name, city: accounts.city, pipeline: accounts.pipeline, category: accounts.category, isSample: accounts.isSample }).from(accounts).orderBy(accounts.name),
    db.select().from(enrichments),
  ]);
  const cells = new Map<string, Map<string, { value: string | null; mode: string }>>();
  for (const v of values) cells.set(v.accountId, (cells.get(v.accountId) ?? new Map()).set(v.field, { value: v.value, mode: v.mode }));
  return accts
    .filter((a) => !a.isSample && (!pipeline || a.pipeline === pipeline))
    .map((a) => ({ ...a, cells: Object.fromEntries(cells.get(a.id) ?? new Map()) as Record<string, { value: string | null; mode: string }> }));
}
