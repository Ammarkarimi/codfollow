import type { Sheet } from "@/lib/tracker";
// Striver / takeuforward (built by scripts/sheets-a/takeuforward.mts)
import striverA2z from "./a/striver-a2z.json";
import striver180 from "./a/striver-180.json";
import striver150 from "./a/striver-150.json";
import striver75 from "./a/striver-75.json";
// Spreadsheet sheets (scripts/sheets-a/love-babbar.mts, apna-college.mts, gsheets.mts)
import loveBabbar450 from "./a/love-babbar-450.json";
import apnaCollege375 from "./a/apna-college-375.json";
import arshGoyal from "./a/arsh-goyal-dsa.json";
import frazLeadcoding from "./a/fraz-leadcoding.json";

/** Sheets compiled by workstream A (Striver, Love Babbar, Apna College, Arsh Goyal, Fraz). */
export const SHEETS_A: Sheet[] = [
  striverA2z,
  striver180,
  striver150,
  striver75,
  loveBabbar450,
  apnaCollege375,
  arshGoyal,
  frazLeadcoding,
] as Sheet[];
