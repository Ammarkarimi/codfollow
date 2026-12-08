import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db";
import { claimsFromIdToken, displayNameFrom, exchangeCode, SignInError } from "@/lib/auth/google";
import { appOrigin, cookieSecure, ensureUserRow } from "@/lib/auth/server";
import { authSecret, createSession, googleConfig, OAUTH_COOKIE, safeNext, SESSION_COOKIE, SESSION_MAX_AGE, userIdForGoogle, verifyValue } from "@/lib/auth/session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

interface OAuthState {
  state: string;
  verifier: string;
  nonce: string;
  next: string;
  t: number;
}

function fail(req: NextRequest, code: string, next = "/today") {
  const res = NextResponse.redirect(new URL(`/signin?error=${encodeURIComponent(code)}&next=${encodeURIComponent(next)}`, appOrigin(req)));
  res.cookies.delete({ name: OAUTH_COOKIE, path: "/api/auth" });
  return res;
}

export async function GET(req: NextRequest) {
  const cfg = googleConfig();
  const secret = authSecret();
  if (!cfg || !secret) return fail(req, "not_configured");

  const params = req.nextUrl.searchParams;
  const saved = await verifyValue<OAuthState>(req.cookies.get(OAUTH_COOKIE)?.value, secret);
  const next = safeNext(saved?.next);
  if (params.get("error")) return fail(req, params.get("error") === "access_denied" ? "cancelled" : "google", next);
  if (!saved || Date.now() - saved.t > 10 * 60_000) return fail(req, "expired", next);
  const code = params.get("code");
  if (!code || params.get("state") !== saved.state) return fail(req, "state", next);

  try {
    const idToken = await exchangeCode({ code, verifier: saved.verifier, redirectUri: `${appOrigin(req)}/api/auth/callback/google`, ...cfg });
    const claims = claimsFromIdToken(idToken, { clientId: cfg.clientId, nonce: saved.nonce });
    const user = { uid: await userIdForGoogle(claims.sub), name: displayNameFrom(claims), picture: claims.picture };
    try {
      await ensureUserRow(await getDb(), user);
    } catch (e) {
      // Sign-in still works without the database; groups and sync create the row on first use.
      console.error("[auth] could not create user row", e);
    }
    const res = NextResponse.redirect(new URL(next, appOrigin(req)));
    res.cookies.set(SESSION_COOKIE, await createSession(user, secret), {
      httpOnly: true,
      secure: cookieSecure(req),
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_MAX_AGE,
    });
    res.cookies.delete({ name: OAUTH_COOKIE, path: "/api/auth" });
    res.headers.set("Cache-Control", "no-store");
    return res;
  } catch (e) {
    if (e instanceof SignInError) return fail(req, e.code, next);
    console.error("[auth] sign-in failed", e);
    return fail(req, "google", next);
  }
}
