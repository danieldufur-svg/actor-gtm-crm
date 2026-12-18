/**
 * Machine rental pipeline pipeline: contractors renting Actor-equipped machines (Actor Fleet).
 * It has its own stages, separate from the demo-client funnel (sourced → live).
 */
export const RENTAL_STAGES = [
  { id: "inquiry", label: "Inquiry" },
  { id: "quoted", label: "Quote sent" },
  { id: "booked", label: "Booked" },
  { id: "on_rent", label: "On rent" },
  { id: "returned", label: "Returned" },
] as const;

export type RentalStage = (typeof RENTAL_STAGES)[number]["id"];
export const RENTAL_STAGE_IDS: RentalStage[] = RENTAL_STAGES.map((s) => s.id);

/** Sales pipeline: selling Actor units outright. */
export const SALES_STAGES = [
  { id: "prospect", label: "Prospect" },
  { id: "qualified", label: "Qualified" },
  { id: "proposal", label: "Proposal sent" },
  { id: "negotiation", label: "Negotiation" },
  { id: "won", label: "Won" },
  { id: "lost", label: "Lost" },
] as const;
export type SalesStage = (typeof SALES_STAGES)[number]["id"];

export const PIPELINES = [
  { id: "demo", label: "Demos pipeline", href: "/" },
  { id: "rental", label: "Machine rental pipeline", href: "/rentals" },
  { id: "sales", label: "Sales pipeline", href: "/sales" },
] as const;
export type PipelineId = (typeof PIPELINES)[number]["id"];

export function isPipeline(v: string): v is PipelineId {
  return PIPELINES.some((p) => p.id === v);
}
export function isRentalStage(v: string): v is RentalStage {
  return RENTAL_STAGE_IDS.includes(v as RentalStage);
}
export function rentalStageLabel(v: string): string {
  return RENTAL_STAGES.find((s) => s.id === v)?.label ?? v;
}
/** Stages of a pipeline that keeps its own stage list (rental, sales); demo uses src/lib/pipeline.ts. */
export function stagesFor(pipeline: string): readonly { id: string; label: string }[] {
  return pipeline === "rental" ? RENTAL_STAGES : pipeline === "sales" ? SALES_STAGES : [];
}
export function isStageOf(pipeline: string, stage: string): boolean {
  return stagesFor(pipeline).some((s) => s.id === stage);
}
export function stageLabelOf(pipeline: string, stage: string): string {
  return stagesFor(pipeline).find((s) => s.id === stage)?.label ?? stage;
}
/** Where a company sits in its own pipeline. */
export function pipelineStageOf(a: { pipeline: string; stage: string; rentalStage: string; salesStage: string }): string {
  return a.pipeline === "rental" ? a.rentalStage : a.pipeline === "sales" ? a.salesStage : a.stage;
}
/** Sales deals still open and untouched for 14+ days get a quiet flag. */
export function salesQuietDays(stage: string, lastTouch: Date, now = new Date()): number | null {
  if (!["prospect", "qualified", "proposal", "negotiation"].includes(stage)) return null;
  const days = Math.floor((now.getTime() - lastTouch.getTime()) / DAY);
  return days >= 14 ? days : null;
}

export function pipelineLabel(v: string): string {
  return PIPELINES.find((p) => p.id === v)?.label ?? v;
}

/** Inquiries and quotes that still need chasing get a quiet flag after this many days. */
export const RENTAL_QUIET_DAYS = 7;
const DAY = 24 * 60 * 60 * 1000;

export function rentalQuietDays(stage: string, lastTouch: Date, now = new Date()): number | null {
  if (!["inquiry", "quoted"].includes(stage)) return null;
  const days = Math.floor((now.getTime() - lastTouch.getTime()) / DAY);
  return days >= RENTAL_QUIET_DAYS ? days : null;
}
