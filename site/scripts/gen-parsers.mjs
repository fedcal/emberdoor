#!/usr/bin/env node
// Fills the region between `<!-- gen:parsers:start -->` and `<!-- gen:parsers:end -->` in
// reference/parsers.md (EN, IT) with the exports of lib/parse/index.mjs and the reason codes
// found in lib/parse/*.mjs. `--check` exits 1 when a page differs. Node standard library only.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DIR = path.join(ROOT, 'plugins', 'emberdoor-core', 'lib', 'parse');
const check = process.argv.includes('--check');

const index = fs.readFileSync(path.join(DIR, 'index.mjs'), 'utf8');
const exportsOf = (file) => [...fs.readFileSync(path.join(DIR, file), 'utf8').matchAll(/^export (?:async )?(?:function|const) ([A-Za-z0-9_]+)/gm)].map((m) => m[1]);

// Public exports per module, in the order index.mjs lists them.
const modules = [];
for (const m of index.matchAll(/export (?:\*|\{([^}]*)\}) from '\.\/([a-z]+)\.mjs'/g)) {
  const names = m[1] ? m[1].split(',').map((s) => s.trim()).filter(Boolean) : exportsOf(`${m[2]}.mjs`);
  modules.push({ file: `${m[2]}.mjs`, names });
}
// Reason codes: every literal first argument of cnm(), per file.
const codes = {};
let dynamic = 0;
for (const f of fs.readdirSync(DIR).filter((n) => n.endsWith('.mjs')).sort()) {
  const src = fs.readFileSync(path.join(DIR, f), 'utf8');
  for (const m of src.matchAll(/\bcnm\(\s*(['`])([^'`$]+)\1/g)) (codes[f] ||= new Set()).add(m[2]);
  dynamic += [...src.matchAll(/\bcnm\(\s*(?!['`]|text|reason\b)/g)].length;
}
const maxBytes = fs.readFileSync(path.join(DIR, 'text.mjs'), 'utf8').match(/MAX_INPUT_BYTES = (.+);/)[1];
const total = Object.values(codes).reduce((n, s) => n + s.size, 0);

const T = {
  en: {
    h1: 'Public exports', c1: 'Module', c2: 'Exports',
    h2: 'Reason codes', intro: `The literal reason codes passed to \`cnm()\`, per module. A few more are built at run time (for example \`unterminated-<type>\` in \`csv.mjs\`) or come from \`decodeText\`; ${total} module and code pairs are listed (38 distinct codes). \`MAX_INPUT_BYTES\` is \`${maxBytes}\` (16 MiB), exported from \`text.mjs\`.`,
  },
  it: {
    h1: 'Esportazioni pubbliche', c1: 'Modulo', c2: 'Esportazioni',
    h2: 'Codici di motivo', intro: `I codici di motivo letterali passati a \`cnm()\`, per modulo. Qualche altro è costruito a runtime (per esempio \`unterminated-<tipo>\` in \`csv.mjs\`) o arriva da \`decodeText\`; le coppie modulo-codice elencate sono ${total} (38 codici distinti). \`MAX_INPUT_BYTES\` vale \`${maxBytes}\` (16 MiB), esportato da \`text.mjs\`.`,
  },
};
const block = (loc) => {
  const t = T[loc];
  let s = `## ${t.h1}\n\n| ${t.c1} | ${t.c2} |\n|---|---|\n${modules.map((m) => `| \`${m.file}\` | ${m.names.map((n) => `\`${n}\``).join(', ')} |`).join('\n')}\n\n`;
  s += `## ${t.h2}\n\n${t.intro}\n\n| ${t.c1} | ${t.h2} |\n|---|---|\n${Object.entries(codes).map(([f, set]) => `| \`${f}\` | ${[...set].sort().map((c) => `\`${c}\``).join(', ')} |`).join('\n')}\n`;
  return s;
};

const START = '<!-- gen:parsers:start -->';
const END = '<!-- gen:parsers:end -->';
let stale = 0;
for (const loc of ['en', 'it']) {
  const file = path.join(ROOT, 'site', 'src', 'content', 'docs', loc, 'reference', 'parsers.md');
  const cur = fs.readFileSync(file, 'utf8');
  const a = cur.indexOf(START); const b = cur.indexOf(END);
  if (a === -1 || b === -1) { console.error(`${file}: markers missing`); process.exit(2); }
  const next = `${cur.slice(0, a + START.length)}\n\n${block(loc)}\n${cur.slice(b)}`;
  if (next === cur) continue;
  stale += 1;
  if (check) console.error(`out of date: ${path.relative(ROOT, file)}`); else fs.writeFileSync(file, next);
}
if (check && stale) process.exit(1);
console.log(check ? 'parsers pages are current' : `updated ${stale} page(s)`);
