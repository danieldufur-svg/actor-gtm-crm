import { NextResponse, type NextRequest } from "next/server";

/**
 * Prototype access gate: HTTP Basic auth when APP_PASSWORD is set (always set it on a deployed
 * copy, since the CRM holds people's phone numbers and emails). The cron route has its own secret.
 * Replace with real accounts (e.g. Supabase Auth) before more than a couple of people use it.
 */
export function proxy(request: NextRequest) {
  const password = process.env.APP_PASSWORD;
  if (!password) return NextResponse.next();

  const header = request.headers.get("authorization") ?? "";
  const [scheme, encoded] = header.split(" ");
  if (scheme === "Basic" && encoded) {
    const decoded = atob(encoded);
    const pass = decoded.slice(decoded.indexOf(":") + 1);
    if (decoded.includes(":") && pass === password) return NextResponse.next();
  }
  return new NextResponse("Authentication required", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="Actor GTM CRM"' },
  });
}

export const config = {
  matcher: ["/((?!api/cron|_next/static|_next/image|favicon.ico).*)"],
};
