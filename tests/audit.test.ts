import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { parseQuestionUrl } from "@/lib/questions";
import { allow, upstreamLimit } from "@/lib/rate-limit";

describe("problem URL host matching", () => {
  it("accepts the real sites and their subdomains", () => {
    expect(parseQuestionUrl("https://leetcode.com/problems/two-sum/")?.platform).toBe("leetcode");
    expect(parseQuestionUrl("https://www.leetcode.com/problems/two-sum/")?.platform).toBe("leetcode");
    expect(parseQuestionUrl("https://leetcode.cn/problems/two-sum/")?.platform).toBe("leetcode");
    expect(parseQuestionUrl("https://practice.geeksforgeeks.org/problems/x/1")?.platform).toBe("gfg");
  });

  it("does not treat look-alike domains as LeetCode or GeeksforGeeks", () => {
    expect(parseQuestionUrl("https://notleetcode.com/problems/two-sum/")?.platform).toBe("other");
    expect(parseQuestionUrl("https://evilgeeksforgeeks.org/problems/x")?.platform).toBe("other");
  });
});

describe("rate limits", () => {
  it("allows up to the limit inside the window, then refuses until it slides", () => {
    const key = `t:${Math.random()}`;
    expect(allow(key, 2, 1000, 0)).toBe(true);
    expect(allow(key, 2, 1000, 10)).toBe(true);
    expect(allow(key, 2, 1000, 20)).toBe(false);
    expect(allow(key, 2, 1000, 1001)).toBe(true);
  });

  it("answers 429 with Retry-After once a visitor exceeds the upstream budget", async () => {
    const req = new NextRequest("http://localhost/api/stats?cf=x", { headers: { "x-forwarded-for": `10.0.0.${Math.floor(Math.random() * 250)}` } });
    for (let i = 0; i < 3; i++) expect(upstreamLimit(req, "test-bucket", 3)).toBeNull();
    const res = upstreamLimit(req, "test-bucket", 3);
    expect(res?.status).toBe(429);
    expect(res?.headers.get("Retry-After")).toBe("60");
    expect(((await res!.json()) as { error: string }).error).toMatch(/Too many requests/);
  });
});
