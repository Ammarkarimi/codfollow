import { describe, expect, it } from "vitest";
import { b64url, createSession, readSession, safeNext, signValue, userIdForGoogle, verifyValue } from "@/lib/auth/session";
import { authorizationUrl, claimsFromIdToken, displayNameFrom, pkceChallenge, SignInError } from "@/lib/auth/google";
import { isPublicPath } from "@/proxy";
import { hashString, isSyncedKey, mergeJson, mergeRaw } from "@/lib/sync/keys";

const SECRET = "test-secret-0123456789abcdef";

function idToken(claims: Record<string, unknown>): string {
  const enc = (o: unknown) => b64url(new TextEncoder().encode(JSON.stringify(o)));
  return `${enc({ alg: "RS256" })}.${enc(claims)}.sig`;
}

describe("signed values and sessions", () => {
  it("round-trips and rejects tampering", async () => {
    const t = await signValue({ a: 1 }, SECRET);
    expect(await verifyValue(t, SECRET)).toEqual({ a: 1 });
    expect(await verifyValue(t, "another-secret-0123456789")).toBeNull();
    const [body, sig] = t.split(".");
    const forged = b64url(new TextEncoder().encode(JSON.stringify({ a: 2 })));
    expect(await verifyValue(`${forged}.${sig}`, SECRET)).toBeNull();
    expect(await verifyValue(`${body}.`, SECRET)).toBeNull();
    expect(await verifyValue("garbage", SECRET)).toBeNull();
    expect(await verifyValue(undefined, SECRET)).toBeNull();
  });

  it("expires sessions and requires a secret", async () => {
    const now = Date.UTC(2026, 0, 1);
    const t = await createSession({ uid: "u_abc", name: "Ada" }, SECRET, now);
    expect((await readSession(t, SECRET, now + 1000))?.uid).toBe("u_abc");
    expect(await readSession(t, SECRET, now + 31 * 24 * 3600_000)).toBeNull();
    expect(await readSession(t, null, now)).toBeNull();
  });

  it("only allows same-site relative redirects", () => {
    expect(safeNext("/arena/two-sum?x=1")).toBe("/arena/two-sum?x=1");
    expect(safeNext("https://evil.example")).toBe("/today");
    expect(safeNext("//evil.example")).toBe("/today");
    expect(safeNext("/\\evil.example")).toBe("/today");
    expect(safeNext("/api/state")).toBe("/today");
    expect(safeNext("/signin?next=/x")).toBe("/today");
    expect(safeNext(null, "/x")).toBe("/x");
  });

  it("derives a stable, opaque user id from the Google account id", async () => {
    const a = await userIdForGoogle("1234567890");
    expect(a).toMatch(/^u_[a-z2-9]{16}$/);
    expect(await userIdForGoogle("1234567890")).toBe(a);
    expect(await userIdForGoogle("1234567891")).not.toBe(a);
    expect(a).not.toContain("1234567890");
  });
});

describe("Google OpenID Connect", () => {
  const base = { iss: "https://accounts.google.com", aud: "client-1", sub: "42", nonce: "n1", exp: 2_000_000_000, name: "Ada Lovelace", picture: "https://x/p.png" };

  it("accepts a valid token and reads only id, name and picture", () => {
    const c = claimsFromIdToken(idToken({ ...base, email: "ada@example.com" }), { clientId: "client-1", nonce: "n1", now: 1_900_000_000_000 });
    expect(c).toEqual({ sub: "42", name: "Ada Lovelace", given_name: undefined, picture: "https://x/p.png" });
    expect(JSON.stringify(c)).not.toContain("example.com");
  });

  it.each([
    ["issuer", { iss: "https://evil.example" }],
    ["audience", { aud: "other-client" }],
    ["nonce", { nonce: "n2" }],
    ["expiry", { exp: 1_000 }],
    ["subject", { sub: "" }],
  ])("rejects a bad %s", (_, patch) => {
    expect(() => claimsFromIdToken(idToken({ ...base, ...patch }), { clientId: "client-1", nonce: "n1", now: 1_900_000_000_000 })).toThrow(SignInError);
  });

  it("builds a PKCE authorization URL without the email scope", async () => {
    const challenge = await pkceChallenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk");
    expect(challenge).toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"); // RFC 7636 appendix B
    const u = new URL(authorizationUrl({ clientId: "c", redirectUri: "https://app/cb", state: "s", nonce: "n", codeChallenge: challenge }));
    expect(u.searchParams.get("scope")).toBe("openid profile");
    expect(u.searchParams.get("code_challenge_method")).toBe("S256");
    expect(u.searchParams.get("redirect_uri")).toBe("https://app/cb");
  });

  it("makes a display name that fits the groups limit", () => {
    expect(displayNameFrom({ sub: "1", name: "  Ada   Lovelace " })).toBe("Ada Lovelace");
    expect(displayNameFrom({ sub: "1" })).toBe("Coder");
    expect(displayNameFrom({ sub: "1", name: "x".repeat(80) })).toHaveLength(40);
  });
});

describe("sign-in gate", () => {
  it("keeps the landing page, portfolios, card, calendar feed and auth routes public", () => {
    for (const p of ["/", "/signin", "/p", "/api/card", "/api/contests/ics", "/api/auth/google", "/api/auth/callback/google"]) expect(isPublicPath(p)).toBe(true);
    for (const p of ["/today", "/arena", "/arena/two-sum", "/sheets", "/groups/join/ABCD2345", "/api/state", "/api/run", "/api/groups", "/api/cardx", "/pp"]) expect(isPublicPath(p)).toBe(false);
  });
});

describe("progress sync", () => {
  it("syncs progress keys but not caches, identity or theme", () => {
    for (const k of ["cf:activity", "cf:sheet-progress", "cf:arena", "cf:arena-code:two-sum:python", "cf:tracker", "cf:goals"]) expect(isSyncedKey(k)).toBe(true);
    for (const k of ["cf:theme", "cf:identity", "cf:activity-queue", "cf:problemset", "cf:sync-meta", "other"]) expect(isSyncedKey(k)).toBe(false);
  });

  it("unions activity logs by id in time order", () => {
    const a = JSON.stringify([{ id: "1", at: "2026-01-01" }, { id: "3", at: "2026-01-03" }]);
    const b = JSON.stringify([{ id: "2", at: "2026-01-02" }, { id: "3", at: "2026-01-03", x: 1 }]);
    const merged = JSON.parse(mergeRaw("cf:activity", a, b, false));
    expect(merged.map((e: { id: string }) => e.id)).toEqual(["1", "2", "3"]);
    expect(merged[2].x).toBe(1);
  });

  it("merges nested progress objects, newer side winning conflicts", () => {
    const local = { "sheet-a": { u1: true, u2: false }, "sheet-b": { u9: true } };
    const remote = { "sheet-a": { u2: true, u3: true } };
    expect(mergeJson(local, remote, true)).toEqual({ "sheet-a": { u1: true, u2: false, u3: true }, "sheet-b": { u9: true } });
    expect(mergeJson(local, remote, false)).toEqual({ "sheet-a": { u1: true, u2: true, u3: true }, "sheet-b": { u9: true } });
    expect(mergeRaw("cf:arena-lang", '"python"', '"javascript"', true)).toBe('"python"');
    expect(mergeRaw("cf:arena-lang", "not json", '"javascript"', false)).toBe('"javascript"');
  });

  it("hashes for change detection", () => {
    expect(hashString("abc")).toBe(hashString("abc"));
    expect(hashString("abc")).not.toBe(hashString("abd"));
  });
});
