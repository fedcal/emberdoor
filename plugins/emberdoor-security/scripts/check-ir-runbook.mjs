#!/usr/bin/env node
/**
 * check-ir-runbook: does an incident runbook save memory before a step that erases it?
 *
 *   node check-ir-runbook.mjs <runbook.md> [more files] [--json]
 *
 * RFC 3227 section 2.1 puts memory among the first things to collect, and section 2.2 says "Don't shutdown until
 * you've completed evidence collection" (https://www.rfc-editor.org/rfc/rfc3227.txt, read on 2026-12-25).
 *
 * It reads headings, list items, paragraphs and lines of code in their order. Where a section is called "Steps" or
 * "Procedure", only that section. It knows a list of English words, below.
 *
 * EXIT CODES: 0 memory is saved before anything erases it, or nothing erases it · 1 a step erases memory before a step
 * saves it, or none saves it · 2 could not measure: a file that cannot be read, no step it knows, or one step that says
 * both. 2 wins over 1, and what was found is still printed. Node standard library only; it runs nothing it reads.
 */
import fs from 'node:fs';

import { startedDirectly } from '../lib/entry.mjs';

const USAGE = 'usage: check-ir-runbook.mjs <runbook.md> [more files] [--json]';
const BOUNDARY = 'This reads the order of the words in the steps. It does not know which machine a step is about, whether a step works, or whether anybody follows it: a person reads the runbook and tries it.';

const MACHINE = '(?:\\w+[ -]){0,3}(?:server|host|machine|instance|vm|node|system|computer|laptop|workstation|container|pod)s?\\b';
const ERASES = [
  're-?imag(?:e|es|ed|ing)\\b', 're-?install(?:s|ed|ing)?\\b', 'wip(?:e|es|ed|ing)\\b', 're-?boot(?:s|ed|ing)?\\b',
  'shut(?:s|ting)?[ -]?down\\b', 'power(?:s|ed|ing)?[ -]?(?:off|down|cycl(?:e|ing))\\b', 'terraform destroy\\b',
  `(?:re-?start|re-?build|re-?deploy|replac|terminat|destroy|delet|eras|format)(?:e|s|es|ed|ing)?\\s+${MACHINE}`,
  `(?:restor|recover)(?:e|es|ed|ing)?\\s+(?:${MACHINE}\\s+)?from\\s+(?:\\w+\\s+){0,3}(?:backup|snapshot|image)\\b`,
].join('|');
const MEMORY = '(?:memory|ram)\\b(?!\\s+(?:usage|use|consumption|limits?|pressure|leaks?))';
const SAVES = [
  `(?:captur|collect|acquir|dump|sav|preserv|export|tak|copy|record|imag)(?:e|es|s|ed|ing)?\\b[^.;:]{0,60}?\\b${MEMORY}`,
  'memory\\s+(?:dump|capture|acquisition|snapshot|image)\\b', 'avml\\b', 'winpmem\\b',
].join('|');
const NOT = "(?:do not|don['\u2019]t|does not|never|must not|should not|cannot|avoid)(?:\\s+(?:yet|ever|just|simply|immediately))?";
const VERB = `(?:${ERASES}|${SAVES}|re-?start|re-?build)`;
/** What stands between two verbs of one prohibition: "restart, reinstall or wipe", "shut down the server or reboot it". */
const NEXT = '(?:\\s*,\\s*(?:(?:or|and|nor)\\s+)?|\\s+(?:or|and|nor)\\s+|\\s+(?:the|a|any|this|that)\\s+(?:\\w+\\s+){1,3}?(?:or|nor)\\s+)';

const erases = new RegExp(`\\b(?:${ERASES})`, 'i');
const saves = new RegExp(`\\b(?:${SAVES})`, 'i');
/** A prohibition is not an order, for each verb it lists. "Without" and "skip" deny only a memory step. */
const denied = new RegExp(`\\b(?:${NOT}\\s+${VERB}(?:${NEXT}${VERB})*|(?:without|skip|no)\\s+(?:a\\s+|the\\s+)?(?:${SAVES}))`, 'gi');

const HEADING = /^ {0,3}(#{1,6})\s+(.*)$/;
const ITEM = /^\s*(?:[-*+]|\d+[.)])\s+(.*)$/;

/** The text in order, one entry for each heading, list item, paragraph and line of code. */
export function blocks(text) {
  const out = [];
  let fence = null;
  let open = null;
  const add = (line, kind, words, level = 0) => { open = { line, kind, text: words.trim(), level }; out.push(open); };
  const lines = text.replace(/^\uFEFF/, '').replace(/^---\r?\n[\s\S]*?\r?\n---(?=\r?\n|$)|<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, '')).split(/\r?\n/);
  lines.forEach((line, i) => {
    const mark = /^\s*(`{3,}|~{3,})/.exec(line)?.[1];
    if (mark && (!fence || mark.startsWith(fence))) { fence = fence ? null : mark; open = null; return; }
    if (fence) { if (line.trim() && !/^\s*#/.test(line)) add(i + 1, 'code', line); open = null; return; }
    const heading = HEADING.exec(line);
    const item = ITEM.exec(line);
    if (!line.trim()) open = null;
    else if (heading) { add(i + 1, 'heading', heading[2], heading[1].length); open = null; } else if (item) add(i + 1, 'item', item[1]);
    else if (open) open.text += ` ${line.trim()}`;
    else add(i + 1, 'text', line);
  });
  return out;
}

/** The section called Steps or Procedure when there is one, else everything. */
export function stepsOf(list) {
  const at = list.findIndex((b) => b.kind === 'heading' && /^(?:[\d.]+\s*)?(?:steps|procedure)\b/i.test(b.text));
  if (at === -1) return list;
  const end = list.findIndex((b, i) => i > at && b.kind === 'heading' && b.level <= list[at].level);
  return list.slice(at + 1, end === -1 ? undefined : end);
}

const short = (text) => (text.length > 120 ? `${text.slice(0, 117)}...` : text);

export function judge(text) {
  const findings = [];
  const unmeasured = [];
  const told = stepsOf(blocks(text)).map((b) => {
    const said = b.text.replace(denied, ' ');
    return { ...b, erases: erases.test(said), saves: saves.test(said) };
  }).filter((b) => b.erases || b.saves);
  const both = told.filter((b) => b.erases && b.saves);
  const saved = told.find((b) => b.saves && !b.erases);
  for (const b of both) if (!saved || saved.line > b.line) unmeasured.push(`line ${b.line}: "${short(b.text)}" saves memory and erases it, and does not show which comes first. Write two steps`);
  for (const b of told.filter((x) => x.erases && !x.saves && !(saved && saved.line < x.line))) {
    if (both.some((x) => x.line < b.line)) continue; // that step already asks to be written again
    findings.push({ rule: 'erased-before-saved', line: b.line, message: `"${short(b.text)}" erases memory, and ${saved ? `the first step that saves it is on line ${saved.line}` : 'no step saves it'}. Save memory and running processes first` });
  }
  if (!told.length) unmeasured.push('no step that saves memory and none that erases it was recognised. The words it knows are English');
  return { findings, unmeasured, savedOn: saved?.line ?? null };
}

function read(file) {
  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(fs.readFileSync(file)) };
  } catch (e) {
    return { error: e.code === 'ENOENT' ? 'does not exist' : `cannot be read as UTF-8 text (${e.code ?? e.message})` };
  }
}

const plain = (v) => String(v).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ');

export function run(argv, out = console.log) {
  const json = argv.includes('--json');
  const files = argv.filter((a) => a !== '--json');
  if (!files.length || files.some((f) => f.startsWith('--'))) { out(`could not measure: ${USAGE}`); return 2; }
  const runbooks = files.map((file) => {
    const got = read(file);
    return { file, ...(got.error ? { findings: [], unmeasured: [got.error], savedOn: null } : judge(got.text)) };
  });
  const code = runbooks.some((r) => r.unmeasured.length) ? 2 : runbooks.some((r) => r.findings.length) ? 1 : 0;
  if (json) { out(JSON.stringify({ code, runbooks, boundary: BOUNDARY }, null, 2)); return code; }
  for (const r of runbooks) {
    out(plain(r.file));
    for (const f of r.findings) out(plain(`  ${f.rule}  line ${f.line}: ${f.message}`));
    for (const u of r.unmeasured) out(plain(`  could not measure  ${u}`));
    if (!r.findings.length && !r.unmeasured.length) out(`  memory is saved on line ${r.savedOn}, before any step that erases it`);
  }
  out(BOUNDARY);
  return code;
}

if (startedDirectly(import.meta.url)) process.exitCode = run(process.argv.slice(2));
