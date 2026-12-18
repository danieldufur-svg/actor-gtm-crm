/**
 * Sign-in for the prototype: one shared password (APP_PASSWORD). Signing in sets a cookie that
 * holds a hash of the password, never the password itself, so changing APP_PASSWORD signs
 * everyone out. Works in the proxy (Web Crypto) and in route handlers.
 */
export const SESSION_COOKIE = "crm_session";

/**
 * The ENR landing page carries Actor's name and asks people for their details, so it only runs
 * while the CRM is password-protected. With no APP_PASSWORD it is switched off entirely.
 */
export function landingPageEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return !!env.APP_PASSWORD?.trim();
}
export const SESSION_DAYS = 30;

export async function sessionToken(password: string): Promise<string> {
  const bytes = new TextEncoder().encode(`actor-gtm-crm:v1:${password}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Same-length string compare that doesn't stop at the first difference. */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Where to send someone after signing in: only a path on this site, never another site. */
export function safeNext(next: unknown): string {
  return typeof next === "string" && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/";
}
