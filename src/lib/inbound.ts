/**
 * Inbound channels: people who came to Actor. Each arrives as a spreadsheet export
 * (the website's demo-request form, Meta Leads Center for Instagram lead ads) uploaded on
 * the Import page, and lands with a temperature and a next step suited to how they came in.
 */
export const INBOUND_CHANNELS = [
  {
    id: "website_demo",
    label: "Website demo requests",
    short: "Website demo",
    temperature: "hot",
    nextStep: "Reply to the demo request within 24 hours",
    howTo: "Export the demo-request form submissions from the website (or the sheet they land in) as .csv or .xlsx.",
  },
  {
    id: "instagram_ad",
    label: "Instagram ad responses",
    short: "Instagram ad",
    temperature: "warm",
    nextStep: "Follow up on their Instagram ad response",
    howTo: "In Meta Business Suite, open Leads Center (or the lead ad form), choose Download, and pick CSV.",
  },
] as const;

export type InboundChannel = (typeof INBOUND_CHANNELS)[number]["id"];
export const isInboundChannel = (v: unknown): v is InboundChannel => INBOUND_CHANNELS.some((c) => c.id === v);
export const inboundChannel = (id: string) => INBOUND_CHANNELS.find((c) => c.id === id);

/**
 * Inbound forms often skip "company". Name the lead after the email's company domain, else the
 * person who wrote in (they gave their details to be contacted).
 */
const FREE_MAIL = /^(gmail|googlemail|yahoo|hotmail|outlook|live|icloud|me|aol|proton|protonmail|msn|comcast|att|sbcglobal|ymail)\./i;
export function fallbackCompany(contactName?: string | null, email?: string | null): string | null {
  const domain = email?.split("@")[1]?.toLowerCase().trim();
  if (domain && !FREE_MAIL.test(domain)) {
    const base = domain.replace(/\.(com|net|org|co|us|io|biz|construction|build)(\.[a-z]{2})?$/, "");
    const words = base.split(/[.-]/).filter(Boolean);
    if (words.length) return words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
  }
  return contactName?.trim() || null;
}
