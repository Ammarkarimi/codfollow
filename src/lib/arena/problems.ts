/**
 * Full arena problems (statements + hidden tests). Server-side only: importing this from a client
 * component would ship the whole 1.4 MB JSON. Pages pass single problems down as props, and the
 * mock interview fetches GET /arena/data/<slug>.
 */
import data from "@/data/arena/problems.json";
import type { ArenaProblem } from "./types";

export const ALL_ARENA_PROBLEMS = data as ArenaProblem[];

const BY_SLUG = new Map(ALL_ARENA_PROBLEMS.map((p) => [p.slug, p]));

export const getArenaProblem = (slug: string): ArenaProblem | undefined => BY_SLUG.get(slug);
