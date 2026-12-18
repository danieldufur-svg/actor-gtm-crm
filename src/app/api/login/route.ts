import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, SESSION_DAYS, safeEqual, safeNext, sessionToken } from "@/lib/session";

/** Checks the shared password from /login and sets the session cookie. */
export async function POST(request: NextRequest) {
  const form = await request.formData();
  const next = safeNext(form.get("next"));
  const password = process.env.APP_PASSWORD?.trim();
  const given = String(form.get("password") ?? "").trim();
  const url = request.nextUrl.clone();
  url.search = "";

  if (!password || !given || !safeEqual(await sessionToken(given), await sessionToken(password))) {
    url.pathname = "/login";
    url.search = `?error=1&next=${encodeURIComponent(next)}`;
    return NextResponse.redirect(url, 303);
  }
  url.pathname = next.split("?")[0];
  url.search = next.includes("?") ? next.slice(next.indexOf("?")) : "";
  const res = NextResponse.redirect(url, 303);
  res.cookies.set(SESSION_COOKIE, await sessionToken(password), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
  return res;
}
