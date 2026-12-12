/**
 * Minimal vCard (.vcf) reader for phone contact exports.
 * Handles iPhone (vCard 3.0) and Android (vCard 2.1, often quoted-printable) exports:
 * line folding, escaped characters, item-grouped properties (item1.TEL) and multiple
 * TEL / EMAIL entries.
 */

export type PhoneContact = {
  name: string;
  org: string | null;
  title: string | null;
  phones: string[]; // normalised, e.g. +14155550100
  emails: string[];
};

type Prop = { name: string; params: Record<string, string>; value: string };

function unfold(text: string): string[] {
  const raw = text.replace(/\r\n?/g, "\n").split("\n");
  const lines: string[] = [];
  for (const line of raw) {
    if (/^[ \t]/.test(line) && lines.length) lines[lines.length - 1] += line.slice(1);
    else if (lines.length && /=$/.test(lines[lines.length - 1]) && /QUOTED-PRINTABLE/i.test(lines[lines.length - 1]))
      lines[lines.length - 1] = lines[lines.length - 1].slice(0, -1) + line; // QP soft line break
    else lines.push(line);
  }
  return lines.filter(Boolean);
}

function parseLine(line: string): Prop | null {
  const i = line.indexOf(":");
  if (i < 0) return null;
  const [head, ...paramParts] = line.slice(0, i).split(";");
  const name = head.replace(/^item\d+\./i, "").toUpperCase();
  const params: Record<string, string> = {};
  for (const p of paramParts) {
    const [k, v] = p.split("=");
    if (v === undefined) params.TYPE = [params.TYPE, k].filter(Boolean).join(",");
    else params[k.toUpperCase()] = v;
  }
  let value = line.slice(i + 1);
  if (/quoted-printable/i.test(params.ENCODING ?? "")) value = decodeQP(value);
  return { name, params, value };
}

function decodeQP(s: string): string {
  const bytes: number[] = [];
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "=" && /^[0-9A-F]{2}$/i.test(s.slice(i + 1, i + 3))) {
      bytes.push(parseInt(s.slice(i + 1, i + 3), 16));
      i += 2;
    } else bytes.push(...new TextEncoder().encode(s[i]));
  }
  return new TextDecoder().decode(new Uint8Array(bytes));
}

const unescape = (s: string) => s.replace(/\\n/gi, " ").replace(/\\([,;\\])/g, "$1").trim();

/** US-centric: 10 digits → +1XXXXXXXXXX; keeps other international numbers with their +. */
export function normalizePhone(raw: string): string | null {
  const plus = raw.trim().startsWith("+");
  const d = raw.replace(/\D/g, "");
  if (d.length === 10) return `+1${d}`;
  if (d.length === 11 && d.startsWith("1")) return `+${d}`;
  if (plus && d.length >= 8) return `+${d}`;
  return null;
}

export function parseVcf(text: string): PhoneContact[] {
  const out: PhoneContact[] = [];
  let props: Prop[] | null = null;
  for (const line of unfold(text)) {
    if (/^BEGIN:VCARD$/i.test(line)) props = [];
    else if (/^END:VCARD$/i.test(line)) {
      if (props) {
        const c = toContact(props);
        if (c) out.push(c);
      }
      props = null;
    } else if (props) {
      const p = parseLine(line);
      if (p) props.push(p);
    }
  }
  return out;
}

function toContact(props: Prop[]): PhoneContact | null {
  const get = (n: string) => props.find((p) => p.name === n)?.value;
  const org = get("ORG") ? unescape(get("ORG")!.split(";")[0]) || null : null;
  let name = get("FN") ? unescape(get("FN")!) : "";
  if (!name && get("N")) {
    const [last, first] = get("N")!.split(";").map(unescape);
    name = [first, last].filter(Boolean).join(" ");
  }
  if (!name) name = org ?? "";
  if (!name) return null;
  const phones = [...new Set(props.filter((p) => p.name === "TEL").map((p) => normalizePhone(p.value)).filter((p): p is string => !!p))];
  const emails = [...new Set(props.filter((p) => p.name === "EMAIL").map((p) => p.value.trim().toLowerCase()).filter((e) => e.includes("@")))];
  return { name, org, title: get("TITLE") ? unescape(get("TITLE")!) || null : null, phones, emails };
}
