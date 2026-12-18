import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, landingPageEnabled, safeEqual, sessionToken } from "@/lib/session";

/** Keep search engines from listing the CRM, password or not. */
function noIndex(res: NextResponse): NextResponse {
  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  return res;
}

/**
 * Prototype access gate, on whenever APP_PASSWORD is set (always set it on a deployed copy: the
 * CRM holds people's phone numbers and emails). Signed in = the session cookie from /login, or
 * HTTP Basic auth (kept for scripts). Pages without either go to /login. The cron route has its
 * own secret. Replace with real accounts (e.g. Supabase Auth) before more than a couple of people use it.
 */
export async function proxy(request: NextRequest) {
  // Trim: a value pasted into Vercel often carries a trailing space or newline.
  const password = process.env.APP_PASSWORD?.trim();
  if (!password) {
    // Open CRM (the owner chose no password). The Actor-branded landing page stays off.
    if (request.nextUrl.pathname.startsWith("/lp") && !landingPageEnabled()) {
      return noIndex(new NextResponse("Not found", { status: 404 }));
    }
    return noIndex(NextResponse.next());
  }

  const path = request.nextUrl.pathname;
  if (path === "/login" || path === "/api/login") return noIndex(NextResponse.next());

  const cookie = request.cookies.get(SESSION_COOKIE)?.value;
  if (cookie && safeEqual(cookie, await sessionToken(password))) return noIndex(NextResponse.next());

  const header = request.headers.get("authorization") ?? "";
  const [scheme, encoded] = header.split(" ");
  if (scheme === "Basic" && encoded) {
    try {
      // Decode as UTF-8 so passwords with accented or other non-ASCII characters still match.
      const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
      const decoded = new TextDecoder().decode(bytes);
      const sep = decoded.indexOf(":");
      if (sep >= 0 && decoded.slice(sep + 1).trim() === password) return noIndex(NextResponse.next());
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
  matcher: ["/((?!api/cron|_next/static|_next/image|favicon.ico|manifest.webmanifest|icons/|apple-icon).*)"],
};
