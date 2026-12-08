import type { ProblemDef } from "../lib";
import { EASY } from "./easy";
import { HARD } from "./hard";
import { MEDIUM_A } from "./medium";
import { MEDIUM_B } from "./medium2";

/** Every arena problem definition, in catalogue order (Easy → Medium → Hard). */
export const ALL_PROBLEMS: ProblemDef[] = [...EASY, ...MEDIUM_A, ...MEDIUM_B, ...HARD];
