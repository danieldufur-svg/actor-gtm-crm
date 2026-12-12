import sfFixture from "./fixtures/sf.json";
import sjFixture from "./fixtures/sanjose.json";
import { normalizeSanJose, sanJoseAdapter, type SanJoseRow } from "./sanjose";
import { normalizeSf, sfAdapter, type SfContactRow, type SfPermitRow } from "./sf";
import type { NormalizedPermit, PermitAdapter } from "./types";

export type PermitsMode = "live" | "mock";

/** PERMITS_MODE=mock replays real records captured on 2026-12-11 (for offline dev and tests). */
export function permitsMode(): PermitsMode {
  return process.env.PERMITS_MODE === "mock" ? "mock" : "live";
}

const mockAdapters: PermitAdapter[] = [
  {
    id: "sf",
    label: "San Francisco DBI (recorded)",
    fetchRecent: async () => normalizeSf(sfFixture.permits as SfPermitRow[], sfFixture.contacts as SfContactRow[]),
  },
  {
    id: "san_jose",
    label: "San José PBCE (recorded)",
    fetchRecent: async () => normalizeSanJose(sjFixture.records as SanJoseRow[]),
  },
];

export function permitAdapters(mode: PermitsMode = permitsMode()): PermitAdapter[] {
  return mode === "mock" ? mockAdapters : [sfAdapter, sanJoseAdapter];
}

export type { NormalizedPermit };
