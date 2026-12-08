import { PLATFORM_BY_ID, platformColor } from "@/lib/platforms/meta";
import type { PlatformId } from "@/lib/types";

/** Judges that sheets link to but CodFollow has no profile adapter for. */
const OTHER_HOSTS: [RegExp, string][] = [
  [/takeuforward\.org$/, "takeuforward"],
  [/naukri\.com$|codingninjas\.com$/, "Code360"],
  [/interviewbit\.com$/, "InterviewBit"],
  [/spoj\.com$/, "SPOJ"],
  [/hackerearth\.com$/, "HackerEarth"],
  [/cses\.fi$/, "CSES"],
];

const isPlatformId = (p: string): p is PlatformId => p in PLATFORM_BY_ID;

/** Human name of the site a problem lives on ("LeetCode", "Code360", …). */
export function platformLabel(platform: string, url?: string): string {
  if (isPlatformId(platform)) return PLATFORM_BY_ID[platform].name;
  if (url) {
    try {
      const host = new URL(url).hostname.replace(/^www\./, "");
      return OTHER_HOSTS.find(([re]) => re.test(host))?.[1] ?? host;
    } catch {
      /* fall through */
    }
  }
  return "Other";
}

/** Platform dot that also accepts sites outside the PlatformId set (drawn in the neutral ink). */
export function SheetPlatformDot({ platform, url, size = 8 }: { platform: string; url?: string; size?: number }) {
  const color = isPlatformId(platform) ? platformColor(platform) : "var(--text-3)";
  return (
    <span
      title={platformLabel(platform, url)}
      aria-hidden
      className="inline-block shrink-0 rounded-full"
      style={{ width: size, height: size, background: color }}
    />
  );
}
