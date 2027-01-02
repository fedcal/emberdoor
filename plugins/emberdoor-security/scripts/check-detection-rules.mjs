#!/usr/bin/env node
/**
 * check-detection-rules: do the Sigma rules of this project have what the specification asks, and do their ATT&CK tags
 * name something that is in a saved release of ATT&CK?
 *
 *   node check-detection-rules.mjs [--root <dir>] [--rules <folder>] [--json]
 *
 * Reads every .yml and .yaml file under the folder (default: rules) and the copy of ATT&CK that the register
 * attack-snapshots names. Offline: it downloads nothing, runs no rule and writes nothing.
 *
 * EXIT CODES: 0 nothing found in any rule · 1 findings, one per line, also when something else was not read · 2 nothing found, and
 * something not measured: no rule, a file that cannot be read, or no saved copy of ATT&CK that is recorded, whole and not
 * expired. What was not read is printed in both cases. Node standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';

import { readAttack } from '../lib/attack.mjs';
import { codeOf, findingLine, options, plain, rootOf } from '../lib/cli.mjs';
import { judgeRule, kindOf, SPEC } from '../lib/detection-rules.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { loadKernel, readRegister } from '../lib/kernel.mjs';
import { readRules } from '../lib/rule-yaml.mjs';
import { printJson } from '../lib/printable.mjs';

const USAGE = 'usage: check-detection-rules.mjs [--root <dir>] [--rules <folder>] [--json]';
const BOUNDARY = 'This reads how a rule is written. It does not say that a rule fires, that it fires on the right events, or that what you do not detect is absent. No tag is not a finding.';
const MAX_RULE = 1024 * 1024;
const MAX_ATTACK = 256 * 1024 * 1024;

/** Every rule file, sorted. A link is not followed: it is said, because the rules behind it were not read. */
function ruleFiles(dir) {
  const files = [];
  const links = [];
  const walk = (at) => {
    for (const e of fs.readdirSync(at, { withFileTypes: true })) {
      const full = path.join(at, e.name);
      if (e.isSymbolicLink()) links.push(full);
      else if (e.isDirectory()) walk(full);
      else if (/\.ya?ml$/i.test(e.name)) files.push(full);
    }
  };
  walk(dir);
  return { files: files.sort(), links: links.sort() };
}

function loadAttack(register, root) {
  const unmeasured = [...register.unmeasured, ...register.findings.map((f) => findingLine(f))].map((u) => `attack-snapshots: ${u}`);
  if (unmeasured.length) return { snapshots: [], unmeasured };
  const snapshots = [];
  for (const row of register.rows) {
    let got;
    try {
      const file = path.join(root, row.file);
      got = fs.statSync(file).size > MAX_ATTACK ? { error: 'it is larger than such a file can be' } : readAttack(fs.readFileSync(file));
    } catch (e) { got = { error: `it cannot be read (${e.code ?? e.message})` }; }
    if (got.error) unmeasured.push(`${row.file}: ${got.error}`);
    else snapshots.push({ ...got, domain: row.domain, file: row.file, expires: row.expires });
  }
  if (!snapshots.length && !unmeasured.length) unmeasured.push('no copy of ATT&CK is recorded, so no tag was compared');
  return { snapshots, unmeasured };
}

function judgeFile(file, rel, { snapshots, whole, parseYaml }) {
  if (fs.statSync(file).size > MAX_RULE) return { unmeasured: [`${rel}: it is larger than a rule file can be`], findings: [], kinds: [] };
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(fs.readFileSync(file)); } catch { return { unmeasured: [`${rel}: it is not UTF-8 text`], findings: [], kinds: [] }; }
  const documents = readRules(text, parseYaml);
  const place = (i) => (documents.length > 1 ? `${rel} (rule ${i + 1})` : rel);
  const out = { unmeasured: documents.length ? [] : [`${rel}: it holds no rule`], findings: [], kinds: [] };
  documents.forEach((d, i) => {
    if (d.error) out.unmeasured.push(`${place(i)}: ${d.error}`);
    else if (kindOf(d.rule) === 'collection') out.unmeasured.push(`${place(i)}: it uses "action", an old way to join rules that this check does not read: write each rule whole`);
    else {
      out.kinds.push(kindOf(d.rule));
      // With no copy of ATT&CK the form of the rule is still judged, and its tags are not.
      const judged = judgeRule(snapshots.length ? d.rule : { ...d.rule, tags: undefined }, snapshots);
      // A tag that is not in the copies that were read may be in the one that was not.
      const unsure = (f) => !whole && f.rule.startsWith('attack-');
      out.findings.push(...judged.filter((f) => !unsure(f)).map((f) => ({ id: place(i), ...f })));
      out.unmeasured.push(...judged.filter(unsure).map((f) => `${place(i)}: ${f.message}, and not every copy could be read`));
    }
  });
  return out;
}

export async function run(argv, { now = new Date(), out = console.log, env = process.env } = {}) {
  const stop = (message) => { out(`could not measure: ${plain(message)}`); return 2; };
  const args = options(argv, { values: ['root', 'rules'], usage: USAGE });
  const root = args.error ? args : rootOf(args);
  if (root.error) return stop(root.error);
  const kernel = await loadKernel({ env });
  if (kernel.error) return stop(kernel.error);
  const folder = path.resolve(root.dir, args.rules ?? 'rules');
  if (!fs.statSync(folder, { throwIfNoEntry: false })?.isDirectory()) return stop(`${args.rules ?? 'rules'} is not a folder of the project: name the folder of the rules with --rules`);
  const { files, links } = ruleFiles(folder);
  const rel = (f) => path.relative(root.dir, f).split(path.sep).join('/');
  const { snapshots, unmeasured } = loadAttack(readRegister(kernel, 'attack-snapshots', { root: root.dir, now }), root.dir);
  const whole = !unmeasured.length;
  if (!files.length) unmeasured.push(`${rel(folder)} holds no .yml or .yaml file`);
  unmeasured.push(...links.map((l) => `${rel(l)}: it is a link, so what is behind it was not read`));
  const judged = files.map((f) => judgeFile(f, rel(f), { snapshots, whole, parseYaml: kernel.parseYaml }));
  const findings = judged.flatMap((j) => j.findings);
  unmeasured.push(...judged.flatMap((j) => j.unmeasured));
  const kinds = judged.flatMap((j) => j.kinds);
  const code = codeOf({ findings, unmeasured });
  const attack = snapshots.map(({ domain, version, modified, file, expires }) => ({ domain, version, modified, file, expires }));
  if (args.json) out(printJson({ code, specification: SPEC, files: files.length, rules: kinds.length, attack, findings, unmeasured, boundary: BOUNDARY }));
  else {
    const others = kinds.filter((k) => k !== 'detection').length;
    out([
      `${kinds.length} rules read in ${files.length} files, against the ${SPEC}${others ? `. ${others} are correlation or filter rules: only their title, status, level and tags were read` : ''}`,
      ...attack.map((a) => `ATT&CK ${a.domain} ${a.version}, released ${a.modified}, from ${a.file}, trusted until ${a.expires}`),
      ...findings.map(findingLine),
      ...unmeasured.map((u) => `could not measure: ${u}`),
      ['Nothing to correct in the way these rules are written.', `There is something to correct.${unmeasured.length ? ' Something else was not measured, see above.' : ''}`, 'COULD NOT MEASURE: this is not a clean answer.'][code],
      BOUNDARY,
    ].map(plain).join('\n'));
  }
  return code;
}

if (startedDirectly(import.meta.url)) {
  process.exitCode = await run(process.argv.slice(2)).catch((e) => { console.log(`could not measure: ${plain(e.message)}`); return 2; });
}
