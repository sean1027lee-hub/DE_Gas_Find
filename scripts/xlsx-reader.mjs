// Minimal, read-only XLSX reader for scripts/update-benchmarks.mjs.
//
// Replaces exceljs, whose dependencies (unzipper, archiver, uuid, glob) carry
// audit findings. Unzips with fflate (no dependencies) and reads only what the
// script needs: sheet names and cell values. The returned object mimics the small
// part of the exceljs API the script uses (worksheets, rowCount, columnCount,
// getRow(r).getCell(c).value), so the parsing code stays unchanged.
//
// Values: numbers (dates stay Excel serial numbers; 1904-based workbooks are
// shifted to the 1900 system), strings, booleans; formulas give their cached
// result; empty and error cells give null.
import { strFromU8, unzipSync } from "fflate";

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

export function decodeXml(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e) => {
    if (e[0] === "#") return String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1)));
    return ENTITIES[e.toLowerCase()];
  });
}

const attr = (tag, name) => {
  const m = new RegExp(`\\s${name}="([^"]*)"`).exec(tag);
  return m ? decodeXml(m[1]) : null;
};

/** Text of all <t> elements inside a fragment (rich text runs are concatenated). */
const texts = (xml) => [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>|<t(?:\s[^>]*)?\/>/g)].map((m) => decodeXml(m[1] ?? "")).join("");

/** "AB12" → 28 (1-based column). */
export function columnIndex(ref) {
  let n = 0;
  for (const ch of ref) {
    const c = ch.charCodeAt(0);
    if (c < 65 || c > 90) break;
    n = n * 26 + (c - 64);
  }
  return n;
}

function resolveTarget(target) {
  if (target.startsWith("/")) return target.slice(1);
  const parts = ["xl"];
  for (const p of target.split("/")) {
    if (p === "..") parts.pop();
    else if (p && p !== ".") parts.push(p);
  }
  return parts.join("/");
}

function parseSheet(xml, shared, date1904) {
  const rows = new Map();
  let rowCount = 0;
  let columnCount = 0;
  for (const rm of xml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const r = Number(attr(rm[1], "r")) || rowCount + 1;
    const cells = new Map();
    let nextCol = 1;
    for (const cm of (rm[2] ?? "").matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = attr(cm[1], "r");
      const c = ref ? columnIndex(ref) : nextCol;
      nextCol = c + 1;
      const type = attr(cm[1], "t") ?? "n";
      const body = cm[2] ?? "";
      const vm = /<v>([\s\S]*?)<\/v>/.exec(body);
      const raw = vm ? decodeXml(vm[1]) : null;
      let value = null;
      if (type === "s") value = raw === null ? null : (shared[Number(raw)] ?? null);
      else if (type === "inlineStr") value = texts(body);
      else if (type === "str") value = raw;
      else if (type === "b") value = raw === null ? null : raw === "1";
      else if (type === "e") value = null;
      else if (raw !== null && raw !== "") {
        const n = Number(raw);
        value = Number.isFinite(n) ? n : null;
      }
      if (value === null || value === "") continue;
      if (date1904 && typeof value === "number" && value > 20000 && value < 80000) value += 1462;
      cells.set(c, value);
      if (c > columnCount) columnCount = c;
    }
    rows.set(r, cells);
    if (r > rowCount) rowCount = r;
  }
  return { rows, rowCount, columnCount };
}

/** Reads an .xlsx buffer. Returns { worksheets: [{ name, rowCount, columnCount, getRow }] }. */
export function readXlsx(buf) {
  const files = unzipSync(new Uint8Array(buf), {
    filter: (f) => f.name.startsWith("xl/") && f.name.endsWith(".xml") || f.name.endsWith(".rels"),
  });
  const text = (name) => (files[name] ? strFromU8(files[name]) : null);
  const workbook = text("xl/workbook.xml");
  if (!workbook) throw new Error("not an xlsx file (xl/workbook.xml missing)");
  const date1904 = /<workbookPr\b[^>]*\sdate1904="(1|true)"/.test(workbook);

  const rels = new Map();
  for (const m of (text("xl/_rels/workbook.xml.rels") ?? "").matchAll(/<Relationship\b[^>]*>/g)) {
    rels.set(attr(m[0], "Id"), attr(m[0], "Target"));
  }
  const sharedXml = text("xl/sharedStrings.xml") ?? "";
  const shared = [...sharedXml.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => texts(m[1]));

  const worksheets = [];
  for (const m of workbook.matchAll(/<sheet\b[^>]*>/g)) {
    const name = attr(m[0], "name");
    const target = rels.get(attr(m[0], "r:id"));
    const xml = target ? text(resolveTarget(target)) : null;
    if (!xml) continue;
    const { rows, rowCount, columnCount } = parseSheet(xml, shared, date1904);
    worksheets.push({
      name,
      rowCount,
      columnCount,
      getRow: (r) => {
        const cells = rows.get(r);
        return { getCell: (c) => ({ value: cells?.get(c) ?? null }) };
      },
    });
  }
  return { worksheets };
}
