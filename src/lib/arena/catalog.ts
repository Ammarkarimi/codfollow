/** Public catalog of built-in arena problems (summaries only). Filled in by the arena feature. */
export interface ArenaSummary {
  slug: string;
  title: string;
  difficulty: "Easy" | "Medium" | "Hard";
  tags: string[];
}

export const ARENA_PROBLEMS: ArenaSummary[] = [];
