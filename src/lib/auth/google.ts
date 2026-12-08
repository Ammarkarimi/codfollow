import { b64url, fromB64url } from "./session";

/**
 * Google sign-in with the OAuth 2.0 authorization-code flow plus PKCE and a nonce (OpenID Connect).
 * The ID token is received directly from Google's token endpoint over TLS, so per OIDC Core §3.1.3.7
 * its signature check may be skipped; issuer, audience, expiry and nonce are still verified.
 * Only the account id ("sub"), name and picture are read. The email address is never requested.
 */

export const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
export const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";

export function randomToken(bytes = 32): string {
  return b64url(crypto.getRandomValues(new Uint8Array(bytes)));
}

export async function pkceChallenge(verifier: string): Promise<string> {
  return b64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));
}

export function authorizationUrl(p: { clientId: string; redirectUri: string; state: string; codeChallenge: string; nonce: string }): string {
  const u = new URL(GOOGLE_AUTH_URL);
  u.searchParams.set("client_id", p.clientId);
  u.searchParams.set("redirect_uri", p.redirectUri);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("scope", "openid profile");
  u.searchParams.set("state", p.state);
  u.searchParams.set("nonce", p.nonce);
  u.searchParams.set("code_challenge", p.codeChallenge);
  u.searchParams.set("code_challenge_method", "S256");
  u.searchParams.set("prompt", "select_account");
  return u.toString();
}

export interface GoogleClaims {
  sub: string;
  name?: string;
  given_name?: string;
  picture?: string;
}

export class SignInError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

/** Validate the ID token's claims. Exported for tests. */
export function claimsFromIdToken(idToken: string, opts: { clientId: string; nonce: string; now?: number }): GoogleClaims {
  const parts = idToken.split(".");
  if (parts.length !== 3) throw new SignInError("bad_token", "Google returned an unreadable sign-in token");
  let c: Record<string, unknown>;
  try {
    c = JSON.parse(new TextDecoder().decode(fromB64url(parts[1])));
  } catch {
    throw new SignInError("bad_token", "Google returned an unreadable sign-in token");
  }
  const now = Math.floor((opts.now ?? Date.now()) / 1000);
  if (c.iss !== "https://accounts.google.com" && c.iss !== "accounts.google.com") throw new SignInError("bad_token", "Sign-in token has the wrong issuer");
  const aud = Array.isArray(c.aud) ? c.aud : [c.aud];
  if (!aud.includes(opts.clientId)) throw new SignInError("bad_token", "Sign-in token was issued for another app");
  if (typeof c.exp !== "number" || c.exp < now - 60) throw new SignInError("expired", "Sign-in token expired. Please try again");
  if (c.nonce !== opts.nonce) throw new SignInError("bad_token", "Sign-in token does not match this request");
  if (typeof c.sub !== "string" || !c.sub) throw new SignInError("bad_token", "Sign-in token has no account id");
  const str = (v: unknown) => (typeof v === "string" && v ? v : undefined);
  return { sub: c.sub, name: str(c.name), given_name: str(c.given_name), picture: str(c.picture) };
}

export async function exchangeCode(p: { code: string; verifier: string; redirectUri: string; clientId: string; clientSecret: string }): Promise<string> {
  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: p.code,
      client_id: p.clientId,
      client_secret: p.clientSecret,
      redirect_uri: p.redirectUri,
      grant_type: "authorization_code",
      code_verifier: p.verifier,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const body = (await res.json().catch(() => ({}))) as { id_token?: string; error?: string; error_description?: string };
  if (!res.ok || !body.id_token) {
    console.error("[auth] token exchange failed", res.status, body.error, body.error_description);
    throw new SignInError("exchange", "Google did not accept the sign-in. Please try again");
  }
  return body.id_token;
}

/** A display name that fits the groups limit, from the Google profile. */
export function displayNameFrom(c: GoogleClaims): string {
  const n = (c.name || c.given_name || "Coder").replace(/\s+/g, " ").trim();
  return n.slice(0, 40) || "Coder";
}
