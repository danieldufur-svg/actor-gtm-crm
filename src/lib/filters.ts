/**
 * Board filters. Each group can have several values picked (Walk-in + Cold call): a card matches
 * if it has any of them. Different groups narrow each other (Permits AND Good fit).
 * In the URL each group is one comma-separated param: /?medium=walk_in,cold_call&fit=good
 */

export const FILTER_KEYS = ["source", "category", "medium", "ctype", "size", "temp", "fit", "qualified"] as const;
export type FilterKey = (typeof FILTER_KEYS)[number];
export type CardFilter = Partial<Record<FilterKey, string[]>>;

/** The card fields a filter looks at. */
export type FilterableCard = {
  source: string;
  category: string | null;
  outreachMedium: string | null;
  type: string;
  companySize: string | null;
  temperature: string | null;
  fitTag: string | null;
  qualified: boolean;
};

export function cardValue(c: FilterableCard, key: FilterKey): string | null {
  switch (key) {
    case "source": return c.source;
    case "category": return c.category;
    case "medium": return c.outreachMedium;
    case "ctype": return c.type;
    case "size": return c.companySize;
    case "temp": return c.temperature;
    case "fit": return c.fitTag;
    case "qualified": return c.qualified ? "yes" : "no";
  }
}

/** Read the URL params, keeping only values that are real options. */
export function parseFilter(sp: Record<string, string | string[] | undefined>, options: Record<FilterKey, readonly string[]>): CardFilter {
  const out: CardFilter = {};
  for (const k of FILTER_KEYS) {
    const raw = sp[k];
    const vals = (Array.isArray(raw) ? raw.join(",") : raw ?? "").split(",").map((v) => v.trim()).filter((v) => options[k].includes(v));
    if (vals.length) out[k] = [...new Set(vals)];
  }
  return out;
}

export function matchesFilter(c: FilterableCard, f: CardFilter, skip?: FilterKey): boolean {
  return FILTER_KEYS.every((k) => k === skip || !f[k]?.length || f[k]!.includes(cardValue(c, k) ?? ""));
}

/** How many cards each option would show, given the other groups' picks. */
export function facetCounts(cards: FilterableCard[], f: CardFilter, key: FilterKey): Record<string, number> {
  const out: Record<string, number> = {};
  for (const c of cards) {
    if (!matchesFilter(c, f, key)) continue;
    const v = cardValue(c, key);
    if (v) out[v] = (out[v] ?? 0) + 1;
  }
  return out;
}

export function toggleValue(f: CardFilter, key: FilterKey, value: string | null): CardFilter {
  const cur = f[key] ?? [];
  const next = value === null ? [] : cur.includes(value) ? cur.filter((v) => v !== value) : [...cur, value];
  const out = { ...f };
  if (next.length) out[key] = next;
  else delete out[key];
  return out;
}

export function filterQuery(f: CardFilter): string {
  const q = new URLSearchParams();
  for (const k of FILTER_KEYS) if (f[k]?.length) q.set(k, f[k]!.join(","));
  return q.toString();
}

export const activeFilterCount = (f: CardFilter) => FILTER_KEYS.reduce((n, k) => n + (f[k]?.length ?? 0), 0);

const TEMP_RANK: Record<string, number> = { hot: 0, warm: 1, cold: 2 };

/** Hot leads first, then warm, cold, and unset; the order within each stays as it was. */
export function hotFirst<T extends { temperature: string | null }>(cards: T[]): T[] {
  return cards
    .map((c, i) => ({ c, i }))
    .sort((a, b) => (TEMP_RANK[a.c.temperature ?? ""] ?? 3) - (TEMP_RANK[b.c.temperature ?? ""] ?? 3) || a.i - b.i)
    .map((x) => x.c);
}
