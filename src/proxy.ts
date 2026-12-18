import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, safeEqual, sessionToken } from "@/lib/session";

/**
 * Prototype access gate, on whenever APP_PASSWORD is set (always set it on a deployed copy: the
 * CRM holds people's phone numbers and emails). Signed in = the session cookie from /login, or
 * HTTP Basic auth (kept for scripts). Pages without either go to /login. The cron route has its
 * own secret. Replace with real accounts (e.g. Supabase Auth) before more than a couple of people use it.
 */
export async function proxy(request: NextRequest) {
  // Trim: a value pasted into Vercel often carries a trailing space or newline.
  const password = process.env.APP_PASSWORD?.trim();
  if (!password) return NextResponse.next();

  const path = request.nextUrl.pathname;
  if (path === "/login" || path === "/api/login") return NextResponse.next();

  const cookie = request.cookies.get(SESSION_COOKIE)?.value;
  if (cookie && safeEqual(cookie, await sessionToken(password))) return NextResponse.next();

  const header = request.headers.get("authorization") ?? "";
  const [scheme, encoded] = header.split(" ");
  if (scheme === "Basic" && encoded) {
    try {
      // Decode as UTF-8 so passwords with accented or other non-ASCII characters still match.
      const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
      const decoded = new TextDecoder().decode(bytes);
      const sep = decoded.indexOf(":");
      if (sep >= 0 && decoded.slice(sep + 1).trim() === password) return NextResponse.next();
    } catch {
      // malformed header: fall through to sign-in
    }
  }

  // Page loads go to the sign-in page; anything else (server actions, fetches) gets a plain 401.
  const wantsPage = request.method === "GET" && (request.headers.get("accept") ?? "").includes("text/html");
  if (wantsPage) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(path + request.nextUrl.search)}`;
    return NextResponse.redirect(url);
  }
  return new NextResponse("Sign in required", { status: 401 });
}

export const config = {
  matcher: ["/((?!api/cron|_next/static|_next/image|favicon.ico).*)"],
};
