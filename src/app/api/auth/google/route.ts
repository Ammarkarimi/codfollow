import { NextResponse, type NextRequest } from "next/server";
import { authorizationUrl, pkceChallenge, randomToken } from "@/lib/auth/google";
import { appOrigin, cookieSecure } from "@/lib/auth/server";
import { authSecret, googleConfig, OAUTH_COOKIE, safeNext, signValue } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

/** Starts Google sign-in: stores state, PKCE verifier and nonce in a short-lived signed cookie. */
export async function GET(req: NextRequest) {
  const cfg = googleConfig();
  const secret = authSecret();
  const next = safeNext(req.nextUrl.searchParams.get("next"));
  if (!cfg || !secret) return NextResponse.redirect(new URL(`/signin?error=not_configured&next=${encodeURIComponent(next)}`, req.url));

  const state = randomToken(16);
  const verifier = randomToken(32);
  const nonce = randomToken(16);
  const redirectUri = `${appOrigin(req)}/api/auth/callback/google`;
  const res = NextResponse.redirect(authorizationUrl({ clientId: cfg.clientId, redirectUri, state, nonce, codeChallenge: await pkceChallenge(verifier) }));
  res.cookies.set(OAUTH_COOKIE, await signValue({ state, verifier, nonce, next, t: Date.now() }, secret), {
    httpOnly: true,
    secure: cookieSecure(req),
    sameSite: "lax",
    path: "/api/auth",
    maxAge: 600,
  });
  res.headers.set("Cache-Control", "no-store");
  return res;
}
