/**
 * Hazard, control, verification (REQ-CONS-IND-036), and for a machine the safety functions a person declared
 * (REQ-CONS-IND-053). Node standard library only. It never adds, ranks or accepts a hazard, and says nothing about whether the list is
 * complete.
 *
 * The file: { "hazards": [{ "id", "description", "source", "controls": [{ "id", "description", "verifiedBy": ["<test file>", "<test file>#<name>",
 * "<id in a test>"], "safetyFunction": true, "requirements": ["REQ-1"], "paths": ["src/stop/**"], "review": { "by", "on", "commit" } }],
 * "residualDecision": "d4" }] }
 */
import fs from 'node:fs';
import path from 'node:path';

import { EXIT } from './project.mjs';
import { normal } from './ids.mjs';
import { allRequirements, readAll, TESTS } from './lifecycle.mjs';
import { levelsIn, once, stopTimesIn, valuesIn } from './safety-words.mjs';

const GLOBS = ['**/{hazards,risk-file,pericoli}.json'];
/** Text where a level or a stop time is looked for, beside the hazard files and the requirements. */
const PROSE = ['README*.md', 'docs/**/*.{md,mdx}'];
const FACT = 'product.safety-function';
const isList = Array.isArray;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Is `name` in the text as whole words? "stops" is not found in "nonstops", and REQ-1 not in REQ-10. */
const holds = (text, name) => new RegExp(`(?<![\\p{L}\\p{N}])${esc(name)}(?![\\p{L}\\p{N}])`, 'u').test(text);
/** An identifier with a number, or a name of two words or more. "t" and "TODO" name no test. */
const namesATest = (ref) => !/^\s*(?:todo|tbd)\b/i.test(ref) && ((ref.trim().length >= 4 && /\p{L}/u.test(ref) && /\d/.test(ref)) || /\p{L}{2,}[\s_-]+\S*\p{L}{2,}/u.test(ref));
const A_TEST = /\b(?:test|tests|it|describe|scenario|scenarios|def test\w*|assert\w*|expect|TEST\w*|Scenario|should)\b|@Test|#\[test\]|\bfunc Test/;

/** A line that begins a test, in the usual languages; the title can stand on the next line. */
const TITLE = /\b(?:test|it|describe|context|scenario|specify|TEST\w*)(?:\.\w+)*\s*\(|\b(?:def|func|fn|fun|void|class|function)\s+\w+|\bScenario(?: Outline)?:|@(?:DisplayName|Test)\b|\b(?:it|test|describe|scenario|specify|should)\s+["'`]/;
/** Words count only as the title of a test: "import assert" stands in every test file. An identifier counts anywhere in it. */
const titled = (text, name) => (/\d/.test(name) ? holds(text, name) || holds(normal(text), normal(name))
  : text.split('\n').some((line, i, all) => (holds(line, name) || holds(normal(line), normal(name))) && (TITLE.test(line) || /(?:\(|@Test\b.*)\s*$/.test(all[i - 1] ?? ''))));

function verified(ref, { root, tests }) {
  const [file, name] = String(ref).split('#');
  const inTests = tests.find((t) => t.file === file.replace(/^\.\//, ''));
  if (inTests && !name) return A_TEST.test(inTests.text) ? null : `${file} holds no test`;
  if (inTests) return titled(inTests.text, name) ? null : `${file} holds no test "${name}"`;
  if (/[\\/]|\.\w{1,5}$/.test(file)) return fs.existsSync(path.join(root, file)) ? `${file} exists and is not a test file this check reads` : `${file} does not exist`;
  if (!namesATest(ref)) return `"${ref}" is not a test file, an identifier or the name of a test`;
  return tests.some((t) => titled(t.text, ref)) ? null : `no test names "${ref}"`;
}

/** The pack whose decisions belong to this file: the one of the chosen packs with a decision per hazard. */
const ownerPack = (project) => project.packs.find((p) => p.doc.decisions?.some((d) => d.each === 'hazard'))?.id ?? null;

export function traceHazards(project, kernel, file = null) {
  const { kit, root } = project;
  const found = file ? [file] : kit.files(root, GLOBS).files;
  if (!found.length) return { unmeasured: ['no hazard file was found: hazards.json, risk-file.json or pericoli.json'] };
  const pack = ownerPack(project);
  const { texts: tests } = readAll(project, kernel, TESTS);
  const requirements = allRequirements(readAll(project, kernel, ['**/{requirements,requisiti}/**/*.{json,md,csv}', '**/{requirements,requisiti,srs}.{json,md,csv}']).texts);
  const ctx = { ...project, tests, requirements, pack, decided: decidedKeys(project) };
  const all = { files: found, hazards: 0, links: 0, findings: [], safetyFunctions: 0, notes: [], unmeasured: [] };
  for (const f of found) {
    const { value, problem } = kit.readJson(root, path.resolve(root, f));
    const list = isList(value) ? value : value?.hazards;
    if (problem || !isList(list)) { all.unmeasured.push(`${f} ${problem ?? 'holds no list "hazards"'}`); continue; }
    if (!list.length) { all.findings.push({ file: f, id: '-', text: 'the list is empty: that is a record for the risk owner to sign, not a result' }); continue; }
    all.hazards += list.length;
    const seen = new Set();
    for (const h of list) {
      const id = typeof h?.id === 'string' && h.id.trim() ? h.id : null;
      const say = (text, what = id) => all.findings.push({ file: f, id: what ?? 'a hazard with no id', text });
      if (!id) { say('has no id'); continue; }
      if (seen.has(id)) say('the same id is used twice');
      seen.add(id);
      if (typeof h.description !== 'string' || !h.description.trim()) say('has no description');
      const controls = isList(h.controls) ? h.controls : [];
      for (const c of controls) controlFindings(ctx, h, c, say, all);
      residual(ctx, h, controls, say, all);
    }
  }
  targets(ctx, found, all, kernel);
  asked(ctx, all);
  return all;
}

function controlFindings(ctx, h, c, say, all) {
  const name = `${h.id} / ${c?.id ?? c?.description ?? 'a control with no id'}`;
  const refs = isList(c?.verifiedBy) ? c.verifiedBy.filter((x) => typeof x === 'string' && x.trim()) : [];
  if (!refs.length) say('nothing verifies this control', name);
  for (const r of refs) { all.links += 1; const why = verified(r, ctx); if (why) say(`missing verification: ${why}`, name); }
  if (c?.safetyFunction === true) { safety(ctx, c, name, say, all); return; }
  if (!asksSafety(ctx) || ctx.kit.decidedNo(ctx.profile, FACT)) return;
  for (const v of once(stopTimesIn(String(c?.description ?? '')))) if (!ctx.decided.has(v.key)) say(`states "${v.said}" for a stop and is not marked a safety function, and that value has no human decision behind it (decision robotics d3)`, name);
}

function safety(ctx, c, name, say, all) {
  const { kit, root, requirements, profile } = ctx;
  if (kit.decidedNo(profile, 'product.safety-function')) { say(`is marked a safety function, and ${profile.provenance['product.safety-function'].decidedBy} recorded that there is none`, name); return; }
  all.safetyFunctions += 1;
  const own = kit.readDecision(root, 'robotics', 'd3', { about: c.id });
  const d3 = own.state === 'recorded' ? own : kit.readDecision(root, 'robotics', 'd3');
  if (d3.state !== 'recorded') say(`no person has recorded what this safety function must do (decision robotics d3): ${d3.problem}`, name);
  const ids = isList(c.requirements) ? c.requirements.map(normal) : [];
  if (!ids.length) say('a safety function with no requirement', name);
  const said = keysOf(`${d3.record?.answer ?? ''} ${[d3.record?.basis ?? []].flat().join(' ')}`);
  for (const id of ids) {
    all.links += 1;
    const r = requirements.get(id);
    if (!r) { say(`names requirement ${id}, which does not exist`, name); continue; }
    if (!ctx.tests.some((t) => normal(t.text).includes(id))) say(`requirement ${id} has no test that carries it`, name);
    for (const v of once(valuesIn(r.body))) if (d3.state !== 'recorded' || !said.has(v.key)) say(`requirement ${id} states "${v.said}", and that value has no human decision behind it`, name);
  }
  for (const v of once(valuesIn(String(c.description ?? '')))) if (d3.state !== 'recorded' || !said.has(v.key)) say(`states "${v.said}", and that value has no human decision behind it`, name);
  if (!isList(c.paths) || !c.paths.length) return;
  const by = c.review;
  if (kit.personProblem(by?.by) || kit.dayProblem(by?.on, ctx.today) || !/^[0-9a-f]{7,40}$/.test(by?.commit ?? '')) { say('its code has no review record with a person, a day and a commit', name); return; }
  const specs = c.paths.map((p) => `:(glob)${p}`);
  const since = kit.git(root, ['log', '--name-only', '--format=', `${by.commit}..HEAD`, '--', ...specs]);
  const dirty = kit.git(root, ['status', '--porcelain=v1', '--untracked-files=all', '--', ...specs]);
  if (since === null || dirty === null) { all.unmeasured.push(`${name}: git cannot compare its code with commit ${by.commit}`); return; }
  const names = [...new Set([...since.split('\n'), ...dirty.split('\n').map((l) => l.slice(3))].filter(Boolean))];
  if (names.length) say(`stale: ${names.slice(0, 3).join(', ')} changed after the review of ${by.on}`, name);
}

function residual({ kit, root, pack, today }, h, controls, say, all) {
  if (!pack) { if (!controls.length) say('has no control'); all.notes.push('no chosen pack asks who accepts the risk that is left, so that was not checked'); return; }
  all.links += 1;
  const d = kit.readDecision(root, pack, 'd4', { answers: ['accepted', 'not-accepted'], about: h.id, today });
  if (d.state === 'recorded' && d.record.answer === 'accepted') return;
  if (d.state === 'recorded') { say(`${d.record.decidedBy} did not accept the risk that is left`); return; }
  say(controls.length ? `nobody has accepted the risk that is left (decision ${pack} d4 about ${h.id}: ${d.problem})` : `has no control, and nobody has accepted it without one (decision ${pack} d4 about ${h.id}: ${d.problem})`);
}

const keysOf = (text) => new Set([...levelsIn(text), ...valuesIn(text)].map((x) => x.key));
/** The levels and values that a person recorded in any D3 record: for the machine, or for one control. */
function decidedKeys({ kit, root }) {
  const dir = path.join(kit.stateBase(root), ...kit.DECISIONS_DIR);
  let names = [];
  try { names = fs.readdirSync(dir).filter((f) => /^robotics\.d3(?:\..+)?\.json$/.test(f)); } catch { /* no decision yet */ }
  const records = names.map((f) => kit.readDecision(root, 'robotics', 'd3', { about: f.split('.').length > 3 ? f.split('.').slice(2, -1).join('.') : null }));
  return keysOf(records.filter((d) => d.state === 'recorded').map((d) => `${d.record.answer} ${[d.record.basis ?? []].flat().join(' ')}`).join('\n'));
}
/** Does a chosen pack ask whether something here keeps people safe? */
const asksSafety = ({ packs }) => packs.some((p) => p.doc.questions?.some((q) => q.fact === FACT));

/** An integrity or performance level, and a stop time, are a person's: they stand in a D3 record or they are reported. */
function targets(ctx, files, all, kernel) {
  if (ctx.kit.decidedNo(ctx.profile, FACT)) {
    const by = ctx.profile.provenance[FACT];
    all.notes.push(`safety functions: not applicable, ${by.decidedBy} recorded on ${by.decidedOn} that there is none`);
    return;
  }
  const machine = asksSafety(ctx);
  const requirementFiles = new Set([...ctx.requirements.values()].map((r) => r.file));
  const prose = machine ? readAll(ctx, kernel, PROSE).texts.filter((t) => !requirementFiles.has(t.file)) : [];
  const sources = [...files.map((f) => ({ file: f, text: kernel.readInside(ctx.root, path.resolve(ctx.root, f)) ?? '', levelsOnly: true })), ...[...ctx.requirements].map(([id, r]) => ({ file: `${r.file} ${id}`, text: r.body, about: `requirement ${id} states` })), ...prose];
  for (const s of sources) {
    for (const t of once(levelsIn(s.text))) if ((machine || !t.key.startsWith('CAT')) && !ctx.decided.has(t.key)) all.findings.push({ file: s.file, id: t.said, text: 'a level with no human decision behind it (decision robotics d3)' });
    // The controls were read one by one, and a requirement of a safety function was reported with it.
    if (machine && !s.levelsOnly) for (const v of once(stopTimesIn(s.text, !s.about))) if (!ctx.decided.has(v.key) && !(s.about && all.findings.some((f) => f.text.startsWith(`${s.about} "${v.said}"`)))) all.findings.push({ file: s.file, id: v.said, text: 'a time for a stop with no human decision behind it (decision robotics d3)' });
  }
}

/** Nobody marked a control and nobody said that there is nothing to mark: that is an open question, not a clean result. */
function asked(ctx, all) {
  if (!asksSafety(ctx) || all.safetyFunctions || !all.hazards || ctx.kit.decidedNo(ctx.profile, FACT)) return;
  const yes = ctx.kit.factValue(ctx.profile, FACT) === true;
  all.findings.push({ file: all.files[0], id: FACT, text: yes ? 'the profile says that something here keeps people safe, and no control is marked "safetyFunction": true' : 'no control is marked a safety function, and no person has said that there is none' });
}

export function hazardsCommand(project, kernel, file, { json }, out, errOut) {
  const r = traceHazards(project, kernel, file);
  if (json) out(JSON.stringify({ statement: project.lines, ...r }, null, 2));
  else if (r.files) {
    for (const f of r.findings) out(`${f.file}  ${f.id}: ${f.text}`);
    for (const n of new Set(r.notes)) out(n);
    out(`${r.hazards} hazards, links checked: ${r.links}, ${r.findings.length} to settle. Whether the list is complete is for the risk owner.`);
  }
  if (r.unmeasured.length) { for (const u of r.unmeasured) errOut(`could-not-measure: ${u}`); return EXIT.notMeasured; }
  return r.findings.length ? EXIT.found : EXIT.clean;
}
