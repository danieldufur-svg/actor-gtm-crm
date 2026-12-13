/**
 * Notes pulled from a call transcript: what happened, what's next, and anything the CRM should
 * remember (fleet size, interest). The built-in extractor below needs no API key; with
 * ANTHROPIC_API_KEY set, src/integrations/call-notes uses Claude for better notes and falls
 * back to this on any error.
 */
import type { CallOutcome } from "./calls";

export type CallNotes = {
  summary: string;
  keyPoints: string[];
  nextStep: string | null;
  fleetSize: number | null;
  temperature: "hot" | "warm" | "cold" | null;
  outcome: CallOutcome;
  engine: "claude" | "built-in";
};

const sentences = (t: string) =>
  t
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.replace(/^(speaker \d+|[a-z]+ ?\d*):\s*/i, "").trim())
    .filter((s) => s.length > 3);

const NUMBER_WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20 };

/** "we run 12 excavators", "six loaders", "a fleet of 9 machines" → the largest count mentioned. */
export function fleetSizeFrom(t: string): number | null {
  const re = /\b(\d{1,4}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty)\s+(?:\w+\s){0,2}?(excavators?|loaders?|machines?|forklifts?|skid ?steers?|dozers?|backhoes?|units?|pieces of equipment)\b/gi;
  let best: number | null = null;
  for (const m of t.matchAll(re)) {
    const n = /^\d+$/.test(m[1]) ? Number(m[1]) : NUMBER_WORDS[m[1].toLowerCase()];
    if (n && n < 5000 && (best === null || n > best)) best = n;
  }
  return best;
}

const NEXT_STEP: [RegExp, string][] = [
  [/\b(site visit|come out|come by|walk the yard|yard visit|visit the (?:yard|site))\b/i, "Book the site visit they asked for"],
  [/\b(demo|show (?:me|us)|see it (?:work|in action))\b/i, "Schedule a demo"],
  [/\b(pric(?:e|ing)|quote|how much|cost)\b/i, "Send pricing"],
  [/\b(call (?:me|us) back|try (?:me|us) (?:again|later)|next week|after the holidays)\b/i, "Call back when they said"],
  [/\b(send (?:me|us) (?:some|more )?(?:info|information|details|an email|a deck))\b/i, "Email them more information"],
];

export function builtInCallNotes(transcript: string): CallNotes {
  const text = transcript.trim();
  const all = sentences(text);
  const lower = text.toLowerCase();
  const notInterested = /\b(not interested|no thanks|take (?:me|us) off|don't call|do not call|we're all set|not a fit)\b/i.test(text);
  const voicemail = /\b(voicemail|leave a message|after the (?:tone|beep)|not available right now)\b/i.test(text) && all.length < 6;
  const nextStep = notInterested ? null : NEXT_STEP.find(([re]) => re.test(text))?.[1] ?? null;
  const positive = /\b(interested|sounds good|love to|let's do|definitely|makes sense|we'd like|we would like)\b/i.test(text);

  const outcome: CallOutcome = voicemail
    ? "voicemail"
    : notInterested
      ? "not_interested"
      : /\b(demo|site visit|meeting)\b/i.test(lower) && /\b(tuesday|wednesday|thursday|friday|monday|tomorrow|next week|\d{1,2}(?::\d{2})?\s?(?:am|pm))\b/i.test(lower)
        ? "meeting_booked"
        : /\b(call (?:me|us) back|try (?:me|us) (?:again|later))\b/i.test(lower)
          ? "callback"
          : "connected";

  const scored = all.map((s, i) => ({
    s,
    i,
    score:
      (fleetSizeFrom(s) ? 3 : 0) +
      (NEXT_STEP.some(([re]) => re.test(s)) ? 2 : 0) +
      (/\b(interested|budget|operator|jobsite|project|timeline|install|data|safety|rental)\b/i.test(s) ? 1 : 0),
  }));
  const keyPoints = scored
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .slice(0, 4)
    .sort((a, b) => a.i - b.i)
    .map((x) => x.s.slice(0, 200));

  const fleetSize = fleetSizeFrom(text);
  const summary =
    voicemail
      ? "Reached voicemail."
      : [
          notInterested ? "Not interested for now." : positive ? "Interested." : "Had a conversation.",
          fleetSize ? `Runs about ${fleetSize} machines.` : "",
          nextStep ? `Next: ${nextStep.toLowerCase()}.` : "",
        ]
          .filter(Boolean)
          .join(" ");

  return {
    summary,
    keyPoints: keyPoints.length ? keyPoints : all.slice(0, 2).map((s) => s.slice(0, 200)),
    nextStep,
    fleetSize,
    temperature: notInterested ? "cold" : outcome === "meeting_booked" || (positive && nextStep) ? "hot" : positive ? "warm" : null,
    outcome,
    engine: "built-in",
  };
}
