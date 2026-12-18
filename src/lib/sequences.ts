/**
 * Email sequences: timed templates with merge fields. The app never sends them: automations write
 * each due step into the Outbox as a draft, and you send it yourself from Gmail ("Open in Gmail").
 * Add or edit a sequence here; the Automations page lists them.
 */

export type MergeContext = {
  company: string;
  firstName?: string | null;
  city?: string | null;
  category?: string | null;
  machines?: string | null; // "4 excavators and 2 wheel loaders"
  firstLine?: string | null; // personal opener (enrichment, AI)
  sender?: string | null;
};

export type SequenceStep = { day: number; subject: string; body: string };
export type Sequence = { id: string; label: string; audience: string; steps: SequenceStep[] };

const SIGN = "\n\n{sender}";

export const SEQUENCES: Sequence[] = [
  {
    id: "intro",
    label: "Intro: autonomy demo",
    audience: "New leads on the Demos pipeline and contractor prospects on Sales",
    steps: [
      {
        day: 0,
        subject: "Autonomous excavators at {company}?",
        body:
          "Hi {first_name},\n\n{first_line}\n\nActor retrofits existing excavators and wheel loaders so they can run repetitive work (trenching, loading, stockpiling) on their own, with an operator supervising. No new machines; the kit goes on the ones you already run{machines_clause}.\n\nWould a 20-minute demo on one of your sites be worth it? I can bring the video of a machine doing a full shift on its own." +
          SIGN,
      },
      {
        day: 3,
        subject: "Re: Autonomous excavators at {company}?",
        body:
          "Hi {first_name},\n\nQuick follow-up. Most contractors we talk to start with one machine on the most repetitive job they have: loading trucks, digging the same trench profile, moving a stockpile. Is there a job like that at {company} right now?" +
          SIGN,
      },
      {
        day: 7,
        subject: "Last note on autonomy for {company}",
        body:
          "Hi {first_name},\n\nI'll stop here. If short-handed operator crews or overtime on night shifts ever comes up, reply \"demo\" and I'll set up a site visit{city_clause}.\n\nThanks either way." +
          SIGN,
      },
    ],
  },
  {
    id: "hot_site_visit",
    label: "Hot lead: book the site visit",
    audience: "Leads you mark Hot",
    steps: [
      {
        day: 0,
        subject: "Site visit at {company}",
        body:
          "Hi {first_name},\n\nThanks for the time. Next step on our side is a short site visit to look at the machines and the job, so we can tell you exactly which one to start with.\n\nDo any of these work: Tuesday or Thursday morning next week? Send me the site address{city_clause} and I'll be there." +
          SIGN,
      },
    ],
  },
  {
    id: "revive",
    label: "Gone quiet: check back in",
    audience: "Deals with no real touch for 14+ days",
    steps: [
      {
        day: 0,
        subject: "Checking in, {company}",
        body:
          "Hi {first_name},\n\nIt's been a couple of weeks, so I wanted to check in. Has anything changed on your side with crews or upcoming earthwork? Happy to pick up wherever we left off." +
          SIGN,
      },
    ],
  },
  {
    id: "dealer",
    label: "Dealer partnership",
    audience: "Dealers and rental fleets on the Sales pipeline",
    steps: [
      {
        day: 0,
        subject: "Autonomy kits for {company}'s customers",
        body:
          "Hi {first_name},\n\n{first_line}\n\nActor makes retrofit autonomy kits for excavators and wheel loaders. Dealers and rental fleets are the fastest way to get them onto machines, and your customers get a way to keep machines working when they can't staff operators.\n\nOpen to a call about a pilot on a few of your rental units?" +
          SIGN,
      },
      {
        day: 5,
        subject: "Re: Autonomy kits for {company}'s customers",
        body:
          "Hi {first_name},\n\nFollowing up. A pilot can be as small as two rental machines for a month, with us covering install and training. Who on your team owns new product lines?" +
          SIGN,
      },
    ],
  },
];

export const sequenceById = (id: string) => SEQUENCES.find((s) => s.id === id);

/** Fill {merge} fields. Missing ones fall back to something that still reads well. */
export function renderTemplate(t: string, ctx: MergeContext): string {
  const first = ctx.firstName?.trim().split(/\s+/)[0] || "there";
  const fields: Record<string, string> = {
    company: ctx.company,
    first_name: first,
    city: ctx.city ?? "",
    category: ctx.category ?? "",
    machines: ctx.machines ?? "",
    machines_clause: ctx.machines ? `, like your ${ctx.machines}` : "",
    city_clause: ctx.city ? ` (I'm often near ${ctx.city.split(",")[0]})` : "",
    first_line: ctx.firstLine?.trim() || `I've been following ${ctx.company}'s work and had a quick idea for your machines.`,
    sender: ctx.sender?.trim() || "Daniel",
  };
  return t
    .replace(/\{(\w+)\}/g, (m, k: string) => (k in fields ? fields[k] : m))
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function renderStep(step: SequenceStep, ctx: MergeContext): { subject: string; body: string } {
  return { subject: renderTemplate(step.subject, ctx), body: renderTemplate(step.body, ctx) };
}

/** Opens a pre-filled Gmail compose window in the browser. */
export function gmailComposeUrl(to: string | null, subject: string, body: string): string {
  const q = new URLSearchParams({ view: "cm", fs: "1", su: subject, body });
  if (to) q.set("to", to);
  return `https://mail.google.com/mail/?${q.toString()}`;
}

export function mailtoUrl(to: string | null, subject: string, body: string): string {
  return `mailto:${encodeURIComponent(to ?? "")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/** "4 excavators and 2 wheel loaders" from machine rows (kind + quantity already expanded). */
export function machinesLine(kinds: (string | null)[]): string | null {
  const counts = new Map<string, number>();
  for (const k of kinds) {
    const kind = (k ?? "").toLowerCase();
    if (!/excavator|wheel loader|skid steer|dozer/.test(kind)) continue;
    counts.set(kind, (counts.get(kind) ?? 0) + 1);
  }
  const parts = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([k, n]) => `${n} ${n === 1 ? k : k + "s"}`);
  return parts.length ? parts.join(" and ") : null;
}
