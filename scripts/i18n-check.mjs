// ตรวจคำแปลหน้า Admin/Teacher: node scripts/i18n-check.mjs [--list] [--json]
//  - รวบรวมคีย์จาก tr("…") trNow("…") tx("…") ทุกไฟล์ใน src และเทียบกับ src/lib/i18n/admin-en.ts
//  - validators.ts / animation-config.ts: ข้อความตรวจข้อมูลประกอบจากหลายท่อน ตรวจเป็นท่อน (แยกตาม ": " ตัวเลข -> {n1})
//  - เตือนข้อความไทยที่ไม่ได้ครอบ tr/tx (เว้นไฟล์ฝั่งนักศึกษา dict.ts และบรรทัดที่มี i18n-ignore)
//  - ผิดพลาด (exit 1): คีย์ที่ไม่มีคำแปล, คำแปลที่ {ตัวแปร} ไม่ตรงกับต้นฉบับ, trNow/tr เรียกระดับโมดูล
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const ts = require("typescript");

const root = process.cwd();
const SRC = path.join(root, "src");
const TH = /[\u0E00-\u0E7F]/;
const CALLS = new Set(["tr", "trNow", "tx"]);
const SEGMENT_FILES = new Set(["src/lib/validators.ts"]);
const SKIP_UNWRAPPED = [/^src\/lib\/topic-categories\.ts$/, /^src\/lib\/i18n\//, /^src\/components\/student\//, /^src\/app\/\(student\)\//];

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.tsx?$/.test(e.name)) out.push(p);
  }
  return out;
}

const enSrc = fs.readFileSync(path.join(SRC, "lib/i18n/admin-en.ts"), "utf8");
const enSf = ts.createSourceFile("admin-en.ts", enSrc, ts.ScriptTarget.Latest, true);
const EN = new Map();
(function scan(n) {
  if (ts.isPropertyAssignment(n) && (ts.isStringLiteral(n.name) || ts.isNoSubstitutionTemplateLiteral(n.name)) && (ts.isStringLiteral(n.initializer) || ts.isNoSubstitutionTemplateLiteral(n.initializer))) {
    EN.set(n.name.text, n.initializer.text);
  }
  n.forEachChild(scan);
})(enSf);

const keys = new Map(); // key -> first location
const problems = [];
const warnings = [];
const vars = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");

function addKey(k, loc) {
  if (!keys.has(k)) keys.set(k, loc);
}

for (const file of walk(SRC)) {
  const rel = path.relative(root, file).replace(/\\/g, "/");
  if (rel === "src/lib/i18n/admin-en.ts" || rel === "src/lib/i18n/dict.ts" || rel === "src/lib/i18n/tr.ts") continue;
  const text = fs.readFileSync(file, "utf8");
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const lines = text.split("\n");
  const loc = (n) => `${rel}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}`;
  const ignoreLine = (n) => /i18n-ignore/.test(lines[sf.getLineAndCharacterOfPosition(n.getStart()).line] ?? "");

  const visit = (n, fnDepth, inCall) => {
    let depth = fnDepth;
    if (ts.isFunctionLike(n) || ts.isClassDeclaration(n)) depth++;
    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && CALLS.has(n.expression.text)) {
      const name = n.expression.text;
      const a = n.arguments[0];
      if (a && (ts.isStringLiteral(a) || ts.isNoSubstitutionTemplateLiteral(a))) {
        if (TH.test(a.text)) addKey(a.text, loc(n));
        if (fnDepth === 0 && (name === "tr" || name === "trNow")) problems.push(`${loc(n)}: ${name}() ระดับโมดูล (ใช้ tx แล้วแปลตอนแสดงผล)`);
      } else if (name !== "tx" && a) {
        warnings.push(`${loc(n)}: ${name}() ที่ไม่ใช่ข้อความตรง ๆ ตรวจคำแปลอัตโนมัติไม่ได้`);
      }
      n.arguments.slice(1).forEach((c) => visit(c, depth, false));
      return;
    }
    if (
      (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateExpression(n) || ts.isJsxText(n)) &&
      !ts.isImportDeclaration(n.parent) && !ts.isLiteralTypeNode(n.parent) && !(ts.isPropertyAssignment(n.parent) && n.parent.name === n)
    ) {
      const raw = ts.isTemplateExpression(n) ? n.head.text + n.templateSpans.map((s) => "\u0000" + s.literal.text).join("") : n.text;
      if (TH.test(raw) && !ignoreLine(n)) {
        if (SEGMENT_FILES.has(rel) && !ts.isJsxText(n)) {
          for (const seg of raw.split(": ")) {
            if (!TH.test(seg) || seg.includes("\u0000")) continue;
            const key = seg.replace(/\d+/g, (() => { let i = 0; return () => `{n${++i}}`; })());
            addKey(key, loc(n));
          }
        } else if (!SKIP_UNWRAPPED.some((re) => re.test(rel))) {
          warnings.push(`${loc(n)}: ข้อความไทยที่ไม่ได้ครอบ tr/tx → ${raw.trim().slice(0, 50).replace(/\u0000/g, "…")}`);
        }
      }
    }
    n.forEachChild((c) => visit(c, depth, inCall));
  };
  visit(sf, 0, false);
}

const missing = [...keys.keys()].filter((k) => !EN.has(k));
const unused = [...EN.keys()].filter((k) => !keys.has(k));
const badVars = [...keys.keys()].filter((k) => EN.has(k) && vars(k) !== vars(EN.get(k)));
const emptyEn = [...EN.entries()].filter(([, v]) => !v.trim() || TH.test(v)).map(([k]) => k);

if (process.argv.includes("--json")) {
  fs.writeFileSync("/tmp/i18n-keys.json", JSON.stringify([...keys.keys()], null, 1));
}
if (process.argv.includes("--list")) for (const k of missing) console.log(k);

for (const k of missing) problems.push(`${keys.get(k)}: ยังไม่มีคำแปล → ${k.slice(0, 70)}`);
for (const k of badVars) problems.push(`${keys.get(k)}: {ตัวแปร} ในคำแปลไม่ตรงต้นฉบับ → ${k.slice(0, 70)}`);
for (const k of emptyEn) problems.push(`admin-en.ts: คำแปลว่างหรือมีภาษาไทยปน → ${k.slice(0, 70)}`);
for (const k of unused) warnings.push(`admin-en.ts: คีย์ที่ไม่มีที่ใช้ → ${k.slice(0, 70)}`);

const showWarn = process.argv.includes("--warn");
console.log(`คีย์ทั้งหมด ${keys.size} · มีคำแปล ${keys.size - missing.length} · ขาด ${missing.length} · คำเตือน ${warnings.length}`);
if (showWarn) for (const w of warnings) console.log("  เตือน", w);
for (const p of problems) console.log("  ผิดพลาด", p);
process.exit(problems.length ? 1 : 0);
