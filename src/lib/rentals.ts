/**
 * Rental customers pipeline: contractors renting Actor-equipped machines (Actor Fleet).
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

export const PIPELINES = [
  { id: "demo", label: "Demo clients", href: "/" },
  { id: "rental", label: "Rental customers", href: "/rentals" },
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
export function pipelineLabel(v: string): string {
  return PIPELINES.find((p) => p.id === v)?.label ?? v;
}

/** Rentals that still need chasing (before the machine goes out) get a quiet flag after this many days. */
export const RENTAL_QUIET_DAYS = 7;
const DAY = 24 * 60 * 60 * 1000;

export function rentalQuietDays(stage: string, lastTouch: Date, now = new Date()): number | null {
  if (!["inquiry", "quoted", "booked"].includes(stage)) return null;
  const days = Math.floor((now.getTime() - lastTouch.getTime()) / DAY);
  return days >= RENTAL_QUIET_DAYS ? days : null;
}
