/**
 * A robot use case in four steps, each closed by a person (REQ-CONS-IND-050). Node standard library only. It reads what exists and never says that a step is good
 * enough: a step is closed when its records are there and a person recorded "yes".
 *
 * The use case: JSON { title, successMeasure, scenarios: [] }, or Markdown with the headings "Success measure" and "Scenarios".
 */
import fs from 'node:fs';
import path from 'node:path';

import { full, isObject, read, schemaProblem } from './common.mjs';

const EMPTY = /^(?:todo|tbd|n\/?a|to be (?:defined|decided)|da (?:definire|decidere)|-+|\.+|…|<[^>]*>)?$/i;
const written = (s) => full(s) && !EMPTY.test(s.trim());

function sections(text) {
  const out = new Map();
  let key = null;
  for (const line of text.replace(/<!--[\s\S]*?-->/g, '').split(/\r?\n/)) {
    const h = /^#{1,6}\s+(.+?)\s*#*$/.exec(line);
    if (h) { key = h[1].toLowerCase(); out.set(key, ''); } else if (key !== null) out.set(key, `${out.get(key)}${line}\n`);
  }
  return out;
}
export function useCase(text, file) {
  if (/\.json$/i.test(file)) {
    let d;
    try { d = JSON.parse(text); } catch { return { problem: `${file} is not JSON` }; }
    if (!isObject(d)) return { problem: `${file} holds no object` };
    return { title: full(d.title) ? d.title : file, measure: written(d.successMeasure) ? d.successMeasure.trim() : null, scenarios: (Array.isArray(d.scenarios) ? d.scenarios : []).map((s) => (typeof s === 'string' ? s : s?.name)).filter(written) };
  }
  const all = sections(text);
  const pick = (re) => [...all].find(([k]) => re.test(k))?.[1].trim() ?? '';
  const measure = pick(/success (?:measure|criteri)|measure of success|(?:misura|criteri[oa]?) di successo/);
  const scenarios = pick(/^scenari/).split('\n').map((l) => /^\s*(?:[-*+]|\d+[.)])\s+(.+)$/.exec(l)?.[1].replace(/[`*]/g, '').trim()).filter(written);
  return { title: /^#\s+(.+)$/m.exec(text)?.[1].trim() ?? file, measure: written(measure) ? measure : null, scenarios };
}

const plain = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const named = (cases, s) => cases.filter((c) => ` ${plain(c.name)} `.includes(` ${plain(s)} `));

function decision(project, id, what) {
  const { kit, root, pack, today } = project;
  const d = pack.decisions.find((x) => x.id === id);
  const r = kit.readDecision(root, 'robotics', id, { answers: d.answers, today });
  if (r.state !== 'recorded') return { open: `${what}: ${d.question} For ${kit.the(d.ownerRole)} (decision robotics ${id}: ${r.problem})` };
  if (d.answers && r.record.answer !== 'yes') return { open: `${r.record.decidedBy} answered "${r.record.answer}" to robotics ${id}: ${d.question}` };
  return { record: r.record };
}

function gates(project, u) {
  const { kit, root, cfg } = project;
  const one = [];
  if (!u.measure) one.push('b01: how will you know that it worked? Write a success measure in the use case. Only you can say it');
  if (!u.scenarios.length) one.push('b01: the use case lists no scenario');
  const place = decision(project, 'd1', 'b02');
  if (place.open) one.push(place.open);
  one.push(decision(project, 'd7', 'step 1').open);

  const two = [];
  const sim = kit.simulationState(root, cfg);
  if (sim.state !== 'current') two.push(`b07: ${sim.line ?? 'robotics.hardwarePaths is not set, so no result can be called current'}`);
  else for (const s of u.scenarios) {
    const c = named(sim.result.cases ?? [], s);
    if (!c.length) two.push(`b07: no result names the scenario "${s.slice(0, 80)}"`);
    else if (c.some((x) => x.state !== 'passed')) two.push(`b07: the scenario "${s.slice(0, 80)}" did not pass`);
  }
  two.push(decision(project, 'd8', 'step 2').open);

  const three = [];
  const test = decision(project, 'd5', 'step 3');
  if (test.open) three.push(test.open);
  else {
    const basis = (Array.isArray(test.record.basis) ? test.record.basis : []).map((b) => (typeof b === 'string' ? b : b?.path ?? '')).filter((b) => full(b) && kit.confineTarget(b));
    if (!basis.some((b) => fs.existsSync(path.join(root, b)))) three.push('b08: the decision d5 names no log of the physical test ("basis": the path of a file in the project)');
  }

  const four = [];
  const { value: index } = kit.readJson(root, path.join(kit.stateBase(root), 'industry', 'index.json'));
  const head = kit.git(root, ['rev-parse', 'HEAD'])?.trim() ?? null;
  if (!index) four.push('no evidence index exists: run `emberdoor industry index`');
  else if (index.commit !== head) four.push('the evidence index was made at another commit: run `emberdoor industry index` again');
  else {
    if (!index.packs?.some((p) => p.id === 'robotics')) four.push('the evidence index does not cover the robotics pack');
    if (index.rollup !== 'evidence-complete') four.push('the evidence index is not complete: `emberdoor industry index` lists what is missing');
    const change = index.rows?.find((r) => r.pack === 'robotics' && r.id === 'b13');
    if (!['present', 'attested'].includes(change?.state)) four.push('b13: there is no change record');
  }
  four.push(decision(project, 'd9', 'step 4').open);
  return [one, two, three, four].map((g) => g.filter(Boolean));
}

const STEPS = [
  ['assessment', [['b01', 'State the use case, its success measure and its scenarios', 'requirements-analyst'], ['b02', 'Record where it runs, who is present and what stops it without this software', 'robotics-engineer']]],
  ['digital-proof', [['b07', 'Write one simulation scenario for each scenario of the use case and run them', 'robotics-engineer'], ['b04', 'List the hazards with the risk owner and link each to a control and a test', 'product-assurance-engineer']]],
  ['physical-proof', [['b08', 'Prepare the test log for the person who will be present; that person runs the test', 'robotics-engineer']]],
  ['rollout', [['b13', 'Write the change record with the parameter files', 'release-engineer'], ['index', 'Build the evidence index and settle what it lists', 'regulatory-evidence-analyst']]],
];

/** { plan, open: [[...], ...], ready: [bool, ...] } or { unmeasured }. A step is ready only when every gate before it is closed. */
export function assess(project, file) {
  const text = read(project, file);
  if (text === null) return { unmeasured: `${file} cannot be read` };
  const u = useCase(text, file);
  if (u.problem) return { unmeasured: u.problem };
  const open = gates(project, u);
  const ready = open.map((_, i) => open.slice(0, i).every((g) => !g.length));
  const plan = {
    schema: 'plan.v1', producedBy: 'emberdoor robotics assess', goal: `${u.title}: ${u.measure ?? 'no success measure yet'}`.slice(0, 400),
    waves: STEPS.map(([id, tasks], i) => ({
      id, tasks: tasks.map(([t, description, agent]) => ({ id: t, description, agent })),
      gate: { ready: ready[i], closed: ready[i] && !open[i].length, open: open[i], waitsFor: ready[i] ? null : STEPS[open.findIndex((g) => g.length)][0] },
    })),
    rollback: 'Go back to the last version a person allowed near people (decision robotics d5), and simulate again before any hardware command.',
    outOfScope: project.lines,
  };
  const bad = schemaProblem(project.kernel, 'plan.v1', plan);
  if (bad) throw new Error(bad);
  return { plan, open, ready };
}
