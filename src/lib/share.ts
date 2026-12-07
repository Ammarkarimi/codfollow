import { PLATFORM_BY_KEY, PLATFORMS, sanitizeHandle } from "./platforms/meta";
import type { Handles } from "./types";

export interface ProfileConfig {
  name?: string;
  handles: Handles;
}

type Params = URLSearchParams | Record<string, string | string[] | undefined>;

function get(params: Params, key: string): string | undefined {
  if (params instanceof URLSearchParams) return params.get(key) ?? undefined;
  const v = params[key];
  return Array.isArray(v) ? v[0] : v;
}

/** Share links are plain, readable query strings: /p?name=Ada&cf=ada&lc=ada_l */
export function parseProfileParams(params: Params): ProfileConfig {
  const handles: Handles = {};
  for (const key of Object.keys(PLATFORM_BY_KEY)) {
    const h = sanitizeHandle(get(params, key));
    if (h) handles[PLATFORM_BY_KEY[key].id] = h;
  }
  const rawName = get(params, "name")?.trim().slice(0, 60);
  return { name: rawName || undefined, handles };
}

export function profileQuery(cfg: ProfileConfig): string {
  const q = new URLSearchParams();
  if (cfg.name) q.set("name", cfg.name);
  for (const p of PLATFORMS) {
    const h = cfg.handles[p.id];
    if (h) q.set(p.key, h);
  }
  return q.toString();
}

export const hasAnyHandle = (h: Handles) => Object.values(h).some(Boolean);
