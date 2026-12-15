import { type NextRequest } from "next/server";
import { aggregate } from "@/lib/aggregate";
import { addDays, todayKey } from "@/lib/dates";
import { INK, SEQ_BLUE, SERIES } from "@/lib/palette";
import { fetchAll } from "@/lib/platforms";
import { PLATFORM_BY_ID, PLATFORMS } from "@/lib/platforms/meta";
import { upstreamLimit } from "@/lib/rate-limit";
import { hasAnyHandle, parseProfileParams } from "@/lib/share";

export const maxDuration = 30;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const fmt = (n: number) => n.toLocaleString("en-US");

/**
 * Embeddable stats card: ![CodFollow](https://<host>/api/card?cf=..&lc=..)
 * Works in GitHub READMEs, Notion, portfolios — anywhere an <img> works.
 */
export async function GET(req: NextRequest) {
  const cfg = parseProfileParams(req.nextUrl.searchParams);
  const mode = req.nextUrl.searchParams.get("theme") === "dark" ? "dark" : "light";
  const ink = INK[mode];
  const series = SERIES[mode];
  if (!hasAnyHandle(cfg.handles))
    return new Response("Add handles, e.g. /api/card?cf=tourist&lc=lee215", { status: 400 });

  // Public (README embeds); the CDN caches each URL, so this only bites on cache misses.
  const limited = upstreamLimit(req, "card", 60);
  if (limited) return limited;
  const a = aggregate(await fetchAll(cfg.handles));
  const name = esc((cfg.name || a.identity.name || "Coder").slice(0, 32));
  const W = 520;
  const H = 210;

  const stat = (x: number, label: string, value: string) =>
    `<text x="${x}" y="92" font-size="24" font-weight="600" fill="${ink.primary}">${value}</text>` +
    `<text x="${x}" y="110" font-size="11" fill="${ink.secondary}">${label}</text>`;

  // 26-week mini heatmap
  const today = todayKey();
  const weeks = 26;
  const end = new Date(`${today}T00:00:00Z`);
  const start = addDays(today, -(weeks * 7 - 1) - end.getUTCDay());
  const max = Math.max(1, ...Object.values(a.calendar));
  let cells = "";
  for (let w = 0; w < weeks + 1; w++)
    for (let d = 0; d < 7; d++) {
      const k = addDays(start, w * 7 + d);
      if (k > today) continue;
      const v = a.calendar[k] ?? 0;
      const fill = v === 0 ? ink.empty : SEQ_BLUE[Math.min(SEQ_BLUE.length - 1, 1 + Math.floor((v / max) * (SEQ_BLUE.length - 2)))];
      cells += `<rect x="${24 + w * 9}" y="${132 + d * 9}" width="7" height="7" rx="1.5" fill="${fill}"><title>${k}: ${v}</title></rect>`;
    }

  const ratings = a.ratings
    .sort((x, y) => y.strength - x.strength)
    .slice(0, 3)
    .map((r, i) => {
      const idx = PLATFORMS.findIndex((p) => p.id === r.platform);
      const y = 140 + i * 20;
      return `<circle cx="${290}" cy="${y - 4}" r="4" fill="${series[idx]}"/>` +
        `<text x="${300}" y="${y}" font-size="12" fill="${ink.secondary}">${esc(PLATFORM_BY_ID[r.platform].name)}</text>` +
        `<text x="${496}" y="${y}" font-size="12" font-weight="600" text-anchor="end" fill="${ink.primary}">${r.current}${r.title && r.title.length <= 10 ? `<tspan font-weight="400" fill="${ink.secondary}"> · ${esc(r.title)}</tspan>` : ""}</text>`;
    })
    .join("");

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="system-ui,-apple-system,'Segoe UI',sans-serif" role="img" aria-label="${name}: ${fmt(a.totalSolved)} problems solved">
<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="12" fill="${ink.surface}" stroke="${ink.border}"/>
<text x="24" y="36" font-size="16" font-weight="600" fill="${ink.primary}">${name}</text>
<text x="24" y="54" font-size="11" fill="${ink.secondary}">${a.platforms.filter((p) => p.ok).map((p) => esc(PLATFORM_BY_ID[p.platform].name)).join(" · ")}</text>
<text x="496" y="36" font-size="11" text-anchor="end" fill="${ink.secondary}">CodScore</text>
<text x="496" y="58" font-size="22" font-weight="700" text-anchor="end" fill="${ink.primary}">${a.score.total}<tspan font-size="11" font-weight="400" fill="${ink.secondary}"> / 1000</tspan></text>
${stat(24, "problems solved", fmt(a.totalSolved))}
${stat(150, "active days", fmt(a.streaks.activeDays))}
${stat(266, "max streak", fmt(a.streaks.max))}
${stat(382, "rated contests", fmt(a.contests.length))}
${cells}
${ratings || `<text x="290" y="150" font-size="12" fill="${ink.secondary}">No rated contests yet</text>`}
<text x="496" y="200" font-size="9" text-anchor="end" fill="${ink.secondary}">codfollow · live stats</text>
</svg>`;

  return new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=86400",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
    },
  });
}
