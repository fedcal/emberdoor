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

const GLOBS = ['**/{hazards,risk-file,pericoli}.json'];
const TARGET = /\b(?:PL ?[a-e]|SIL ?[1-4]|ASIL ?[A-D])\b/g;
const VALUE = /(?<![\w.,])\d+(?:[.,]\d+)?\s?(?:ms|s|sec|N|mm\/s|m\/s|kg|°C|bar)\b(?!\/)/g;
const isList = Array.isArray;

function verified(ref, { root, tests }) {
  const [file, name] = String(ref).split('#');
  const inTests = tests.find((t) => t.file === file.replace(/^\.\//, ''));
  if (inTests) return !name || inTests.text.includes(name) ? null : `${file} holds no "${name}"`;
  if (/[\\/]|\.\w{1,5}$/.test(file)) return fs.existsSync(path.join(root, file)) ? `${file} exists and is not a test file this check reads` : `${file} does not exist`;
  return tests.some((t) => t.text.includes(ref) || normal(t.text).includes(normal(ref))) ? null : `no test names "${ref}"`;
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
  const ctx = { ...project, tests, requirements, pack };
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
  return all;
}

function controlFindings(ctx, h, c, say, all) {
  const name = `${h.id} / ${c?.id ?? c?.description ?? 'a control with no id'}`;
  const refs = isList(c?.verifiedBy) ? c.verifiedBy.filter((x) => typeof x === 'string' && x.trim()) : [];
  if (!refs.length) say('nothing verifies this control', name);
  for (const r of refs) { all.links += 1; const why = verified(r, ctx); if (why) say(`missing verification: ${why}`, name); }
  if (c?.safetyFunction === true) safety(ctx, c, name, say, all);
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
  const decided = `${d3.record?.answer ?? ''} ${(d3.record?.basis ?? []).join?.(' ') ?? ''}`.replace(/\s/g, '').toLowerCase();
  const said = (t) => decided.includes(t.replace(/\s/g, '').toLowerCase());
  for (const id of ids) {
    all.links += 1;
    const r = requirements.get(id);
    if (!r) { say(`names requirement ${id}, which does not exist`, name); continue; }
    if (!ctx.tests.some((t) => normal(t.text).includes(id))) say(`requirement ${id} has no test that carries it`, name);
    for (const v of new Set(r.body.match(VALUE) ?? [])) if (d3.state !== 'recorded' || !said(v)) say(`requirement ${id} states "${v}", and that value has no human decision behind it`, name);
  }
  for (const v of new Set(String(c.description ?? '').match(VALUE) ?? [])) if (d3.state !== 'recorded' || !said(v)) say(`states "${v}", and that value has no human decision behind it`, name);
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

/** An integrity or performance level is a person's: it stands in a D3 record or it is reported. */
function targets(ctx, files, all, kernel) {
  if (ctx.kit.decidedNo(ctx.profile, 'product.safety-function')) {
    const by = ctx.profile.provenance['product.safety-function'];
    all.notes.push(`safety functions: not applicable, ${by.decidedBy} recorded on ${by.decidedOn} that there is none`);
    return;
  }
  const dir = path.join(ctx.kit.stateBase(ctx.root), ...ctx.kit.DECISIONS_DIR);
  let decided = '';
  try { decided = fs.readdirSync(dir).filter((f) => /^robotics\.d3(?:\..+)?\.json$/.test(f)).map((f) => ctx.kit.readDecision(ctx.root, 'robotics', 'd3', { about: f.split('.').length > 3 ? f.split('.').slice(2, -1).join('.') : null })).filter((d) => d.state === 'recorded').map((d) => JSON.stringify(d.record)).join(' '); } catch { /* no decision yet */ }
  const known = decided.replace(/\s/g, '').toLowerCase();
  const sources = [...files.map((f) => ({ file: f, text: kernel.readInside(ctx.root, path.resolve(ctx.root, f)) ?? '' })), ...[...ctx.requirements].map(([id, r]) => ({ file: `${r.file} ${id}`, text: r.body }))];
  for (const s of sources) for (const t of new Set(s.text.match(TARGET) ?? [])) if (!known.includes(t.replace(/\s/g, '').toLowerCase())) all.findings.push({ file: s.file, id: t, text: 'a level with no human decision behind it (decision robotics d3)' });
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
