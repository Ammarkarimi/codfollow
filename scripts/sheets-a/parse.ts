// Pure parsing helpers for the workstream-A sheet builders. No network, no side effects, so the
// unit tests (tests/sheets-a.test.ts) can import them directly.
import { inflateRawSync } from "node:zlib";

export const tidyTitle = (s: string) =>
  s
    .replace(/\s+/g, " ")
    .replace(/\s*\(\s*\)\s*$/, "")
    .trim();

/** Strip tracking parameters and normalise hosts that moved. */
export function canonicalUrl(raw: string): string {
  const u = new URL(raw.trim());
  u.hash = "";
  u.search = "";
  u.protocol = "https:";
  const host = u.hostname.replace(/^www\./, "");
  if (host === "codingninjas.com" && /^\/(codestudio|studio)\/problems\//.test(u.pathname)) {
    return `https://www.naukri.com/code360/problems/${u.pathname.split("/")[3]}`;
  }
  if (host === "naukri.com") u.hostname = "www.naukri.com";
  if (host === "interviewbit.com") {
    const slug = u.pathname.split("/").filter(Boolean)[1];
    if (slug) return `https://www.interviewbit.com/problems/${slug}/`;
  }
  if (host === "spoj.com") {
    const code = u.pathname.split("/").filter(Boolean)[1];
    if (code) return `https://www.spoj.com/problems/${code.toUpperCase()}/`;
  }
  return u.href;
}

// ---------------------------------------------------------------------------------------------
// takeuforward.org: sheets are server-rendered React; the syllabus rides in the RSC payload
// ---------------------------------------------------------------------------------------------

export interface TufNode {
  id: number;
  slug: string;
  type: "category" | "item" | "contest";
  label: string;
  layoutType?: string;
  leetcode_link?: string;
  difficulty?: string;
  isPremium?: boolean;
  children?: TufNode[];
}

/** Concatenates the `self.__next_f.push([1, "…"])` chunks of a Next.js App Router page. */
export function rscPayload(html: string): string {
  let out = "";
  for (const m of html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)) out += JSON.parse(m[1]) as string;
  return out;
}

/** Reads the JSON value that starts at `start` (an object or array) without evaluating anything. */
export function readJsonValue(text: string, start: number): unknown {
  let depth = 0;
  let inStr = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (ch === "\\") i++;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === "{" || ch === "[") depth++;
    else if (ch === "}" || ch === "]") {
      depth--;
      if (depth === 0) return JSON.parse(text.slice(start, i + 1));
    }
  }
  throw new Error("unterminated JSON value");
}

/** Decodes TUF's column-packed syllabus ({fields, rows, roots}) into a tree. */
export function tufSyllabus(html: string): { name: string; tree: TufNode[] } {
  const rsc = rscPayload(html);
  const at = rsc.indexOf('"sheet_syllabus":');
  if (at < 0) throw new Error("sheet_syllabus not found: page layout changed");
  const syl = readJsonValue(rsc, rsc.indexOf("{", at)) as { fields: string[][]; rows: unknown[][]; roots: number[] };
  const nameAt = rsc.indexOf('"info":{');
  const info = nameAt >= 0 ? (readJsonValue(rsc, rsc.indexOf("{", nameAt)) as { name?: string }) : {};
  const node = (i: number): TufNode => {
    const [shape, ...values] = syl.rows[i] as [number, ...unknown[]];
    const rec = Object.fromEntries(syl.fields[shape].map((f, k) => [f, values[k]])) as Record<string, unknown>;
    const n = rec as unknown as TufNode;
    if (Array.isArray(rec.children)) n.children = (rec.children as number[]).map(node);
    n.label = String(rec.label ?? "").trim();
    return n;
  };
  return { name: String(info.name ?? ""), tree: syl.roots.map(node) };
}

export const TUF_LEVEL: Record<string, string> = { basic: "Easy", core: "Medium", pro: "Hard" };

/** Practice URL of a TUF problem page (slugs keep their punctuation, percent-encoded). */
export const tufPracticeUrl = (slug: string) => `https://takeuforward.org/practice/dsa/${encodeURIComponent(slug)}`;

// ---------------------------------------------------------------------------------------------
// .xlsx reading (Google Sheets / Drive exports) without dependencies
// ---------------------------------------------------------------------------------------------

function unzip(buf: Buffer): Map<string, Buffer> {
  const files = new Map<string, Buffer>();
  let eocd = -1;
  for (let i = buf.length - 22; i >= 0; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("not a zip file");
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  for (let k = 0; k < count; k++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error("bad zip directory");
    const method = buf.readUInt16LE(p + 10);
    const size = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nameLen);
    const dataAt = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const data = buf.subarray(dataAt, dataAt + size);
    files.set(name, method === 8 ? inflateRawSync(data) : Buffer.from(data));
    p += 46 + nameLen + extraLen + commentLen;
  }
  return files;
}

const unescapeXml = (s: string) =>
  s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, "&");

const textOf = (xml: string) => unescapeXml([...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => m[1]).join(""));

export interface XlsxCell {
  value: string;
  /** Hyperlink target, if the cell has one. */
  link?: string;
  /** Solid fill colour (ARGB hex) of the cell, if any. */
  fill?: string;
}

export interface XlsxSheet {
  name: string;
  /** cells.get("B12") */
  cells: Map<string, XlsxCell>;
  maxRow: number;
}

export function readXlsx(buf: Buffer): XlsxSheet[] {
  const files = unzip(buf);
  const str = (name: string) => files.get(name)?.toString("utf8") ?? "";
  const shared = [...str("xl/sharedStrings.xml").matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => textOf(m[1]));

  const styles = str("xl/styles.xml");
  const fills = [...styles.matchAll(/<fill>([\s\S]*?)<\/fill>/g)].map((m) => /<fgColor rgb="([0-9A-F]+)"/i.exec(m[1])?.[1]);
  const xfs = [...(/<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/.exec(styles)?.[1] ?? "").matchAll(/<xf ([^>]*)/g)].map((m) => Number(/fillId="(\d+)"/.exec(m[1])?.[1] ?? 0));

  const rels = (xml: string) => {
    const out = new Map<string, string>();
    for (const m of xml.matchAll(/<Relationship ([^>]*?)\/?>/g)) {
      const id = /Id="([^"]+)"/.exec(m[1])?.[1];
      const target = /Target="([^"]+)"/.exec(m[1])?.[1];
      if (id && target) out.set(id, unescapeXml(target));
    }
    return out;
  };
  const wbRels = rels(str("xl/_rels/workbook.xml.rels"));

  const sheets: XlsxSheet[] = [];
  for (const m of str("xl/workbook.xml").matchAll(/<sheet ([^>]*?)\/?>/g)) {
    const name = unescapeXml(/name="([^"]+)"/.exec(m[1])?.[1] ?? "");
    const rid = /r:id="([^"]+)"/.exec(m[1])?.[1] ?? "";
    let target = (wbRels.get(rid) ?? "").replace(/^\//, "");
    if (!target.startsWith("xl/")) target = `xl/${target}`;
    const xml = str(target);
    const cells = new Map<string, XlsxCell>();
    let maxRow = 0;
    for (const c of xml.matchAll(/<c r="([A-Z]+)(\d+)"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const [, col, row, attrs, inner = ""] = c;
      const v = /<v>([\s\S]*?)<\/v>/.exec(inner)?.[1];
      const is = /<is>([\s\S]*?)<\/is>/.exec(inner)?.[1];
      let value = "";
      if (/t="s"/.test(attrs) && v !== undefined) value = shared[Number(v)] ?? "";
      else if (is !== undefined) value = textOf(is);
      else if (v !== undefined) value = unescapeXml(v);
      const style = /\ss="(\d+)"/.exec(attrs)?.[1];
      const fill = style ? fills[xfs[Number(style)]] : undefined;
      cells.set(`${col}${row}`, { value, fill });
      maxRow = Math.max(maxRow, Number(row));
    }
    const sheetRels = rels(str(target.replace("worksheets/", "worksheets/_rels/") + ".rels"));
    for (const h of xml.matchAll(/<hyperlink ([^>]*?)\/?>/g)) {
      const ref = /ref="([^"]+)"/.exec(h[1])?.[1];
      const id = /r:id="([^"]+)"/.exec(h[1])?.[1];
      if (!ref || !id) continue;
      const cell = cells.get(ref) ?? { value: "" };
      cell.link = sheetRels.get(id);
      cells.set(ref, cell);
    }
    sheets.push({ name, cells, maxRow });
  }
  return sheets;
}
