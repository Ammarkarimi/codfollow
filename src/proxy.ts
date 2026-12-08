import { NextResponse, type NextRequest } from "next/server";
import { authRequired, authSecret, readSession, SESSION_COOKIE } from "@/lib/auth/session";

/**
 * Sign-in gate. Everything except the landing page, the sign-in page, public portfolios, the README
 * card and the contest calendar feed needs a Google session. Pages redirect to /signin; API calls
 * get a 401. This is an optimistic check on a signed cookie: routes that touch stored data also
 * verify the session themselves.
 */

const PUBLIC_PATHS = new Set(["/", "/signin", "/p", "/api/card", "/api/contests/ics"]);

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.has(pathname) || pathname.startsWith("/api/auth/");
}

export async function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (!authRequired() || isPublicPath(pathname)) return NextResponse.next();

  const session = await readSession(req.cookies.get(SESSION_COOKIE)?.value, authSecret());
  if (session) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Sign in to continue" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  const url = req.nextUrl.clone();
  url.pathname = "/signin";
  url.search = `?next=${encodeURIComponent(pathname + search)}`;
  return NextResponse.redirect(url);
}

export const config = {
  // Skip Next internals and static files (anything with a file extension, e.g. /runners/js-runner.js).
  matcher: ["/((?!_next/static|_next/image|_next/data|favicon.ico|icon|apple-icon|opengraph-image|robots.txt|sitemap.xml|.*\\.[a-zA-Z0-9]+$).*)"],
};
