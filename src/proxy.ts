import { NextResponse, type NextRequest } from "next/server";

/**
 * Prototype access gate: HTTP Basic auth when APP_PASSWORD is set (always set it on a deployed
 * copy, since the CRM holds people's phone numbers and emails). The cron route has its own secret.
 * Replace with real accounts (e.g. Supabase Auth) before more than a couple of people use it.
 */
export function proxy(request: NextRequest) {
  // Trim: a value pasted into Vercel often carries a trailing space or newline.
  const password = process.env.APP_PASSWORD?.trim();
  if (!password) return NextResponse.next();

  const header = request.headers.get("authorization") ?? "";
  const [scheme, encoded] = header.split(" ");
  if (scheme === "Basic" && encoded) {
    // Decode as UTF-8 so passwords with accented or other non-ASCII characters still match.
    const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
    const decoded = new TextDecoder().decode(bytes);
    const sep = decoded.indexOf(":");
    if (sep >= 0 && decoded.slice(sep + 1).trim() === password) return NextResponse.next();
  }
  return new NextResponse("Authentication required", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="Actor GTM CRM"' },
  });
}

export const config = {
  matcher: ["/((?!api/cron|_next/static|_next/image|favicon.ico).*)"],
};
