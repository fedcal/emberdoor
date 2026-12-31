/**
 * The state of each flow of data/flows.json: what the work left behind, for the controls the flow serves. The states and
 * their exit codes stand in flow-state.mjs. A register that no enabled plugin describes is "could-not-measure": the flow
 * was not looked at, and nobody may read that as a pass. Node standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { profileOf } from './adopted.mjs';
import { RULES } from './flow-rules.mjs';
import { joined, registerState, state } from './flow-state.mjs';
import { ELEMENTS } from './ims-elements.mjs';
import { imsFile, readRegister } from './kernel.mjs';
import { runGit } from './safe-git.mjs';
import { siblingPlugin } from './siblings.mjs';
import { CATALOGUE, PLUGIN_ROOT, readJson } from './standards-catalogue.mjs';

export const FLOWS = path.join(PLUGIN_ROOT, 'data', 'flows.json');
const OBSERVABLE = ['full', 'partial', 'none'];
const RECORDS = ['register', 'ims', 'artefact', 'attestation'];

/** Map of control id to control, from our packs and those of the plugins that may be installed beside. */
export function controlsOf(kernel) {
  const roots = [PLUGIN_ROOT, ...['emberdoor-legal', 'emberdoor-tax'].map((n) => siblingPlugin(n)).filter(Boolean)];
  const { packs } = kernel.packs.loadPacks({ sources: roots.map((root) => ({ plugin: path.basename(root), root, packsDir: path.join(root, 'packs') })) });
  return new Map(packs.flatMap((p) => p.controls.map((c) => [c.controlId, { ...c, pack: p.id }])));
}

/** What is wrong in the table itself: a control that no pack holds any more, a standard that the catalogue does not know. */
export function wrongFlows(rows, controls, standards) {
  const ids = rows.map((r) => r.id);
  return rows.flatMap((r) => [
    ...(/^F\d{2}$/.test(r.id ?? '') ? [] : ['its id is not F and two digits']),
    ...(ids.indexOf(r.id) === ids.lastIndexOf(r.id) ? [] : ['its id is there twice']),
    ...['domain', 'flow', 'trigger', 'mechanism', 'owner', 'milestone'].filter((k) => typeof r[k] !== 'string' || !r[k]).map((k) => `it has no ${k}`),
    ...(OBSERVABLE.includes(r.repoObservable) ? [] : ['repoObservable must be full, partial or none']),
    ...(r.records?.length && r.records.every((x) => RECORDS.some((k) => x[k])) ? [] : ['it names no record, or one of an unknown kind']),
    ...(r.rules ?? []).filter((k) => !Object.hasOwn(RULES, k)).map((k) => `the rule ${k} does not exist`),
    ...(r.controls ?? []).filter((c) => !controls.has(c)).map((c) => `no installed pack holds the control ${c}`),
    ...(r.standards ?? []).filter((s) => !standards.has(s)).map((s) => `the catalogue has no row ${s}`),
    ...(r.standards?.length ? [] : ['it serves no standard']),
  ].map((w) => `${r.id}: ${w}`));
}

/** true, false, or null when a fact that decides is not known. */
function applies(row, facts) {
  const values = (row.appliesWhen?.anyOf ?? []).map((f) => facts[f]);
  if (!values.length || values.includes(true)) return true;
  return values.every((v) => v === false) ? false : null;
}

/** The day git last recorded a file, or null when git does not keep it. */
function recordedOn(root, file) {
  try { return runGit(root, ['ls-files', '--', file]).trim() && runGit(root, ['log', '-1', '--format=%cs', '--', file]).trim() || null; } catch { return null; }
}

/** Contracts of some kinds, wherever the project keeps them: on the blackboard, or in docs/. */
function artefacts(project, schemas) {
  const found = [];
  const walk = (dir) => {
    for (const e of fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }) : []) {
      const file = path.join(dir, e.name);
      if (e.isDirectory()) walk(file);
      else if (e.isFile() && e.name.endsWith('.json')) {
        const { value, why } = readJson(file);
        if (why) { if (schemas.some((s) => e.name.includes(s.replace(/\.v\d+$/, '')))) found.push({ file, why }); } else if (schemas.includes(value?.schema)) found.push({ file, value });
      }
    }
  };
  [path.join(project.base, 'blackboard'), path.join(project.root, 'docs')].forEach(walk);
  return found;
}

function artefactState(project, schemas) {
  const found = artefacts(project, schemas);
  const name = schemas.join(' or ');
  if (!found.length) return state('gap', { why: `no ${name} in .emberdoor/blackboard or docs` });
  const dir = path.join(siblingPlugin('emberdoor-core'), 'schemas');
  const parts = found.map(({ file, value, why }) => {
    if (why) return state('could-not-measure', { why });
    const wrong = project.kernel.core.validate(project.kernel.core.loadSchema(value.schema, dir).schema, value, { schemaDir: dir });
    if (wrong.length) return state('gap', { why: `${path.relative(project.root, file)} is not a valid ${value.schema}: ${wrong[0]}`, records: file });
    const day = recordedOn(project.root, file);
    if (!day) return state('undetermined', { ask: `When was ${path.relative(project.root, file)} written? Git does not keep it, so nothing dates it.`, records: file });
    return day >= project.from && day <= project.on ? state('evidence-complete', { records: file }) : state('no-occurrence', { why: `${path.relative(project.root, file)} was last recorded on ${day}`, records: file });
  });
  return joined(parts);
}

/** One control that leaves no trace: attested by a named person, or a question. */
function attestedControl(project, row, id, statements) {
  const facts = kernelFacts(project, project.controls.get(id)?.appliesWhen).filter((f) => f.startsWith('site.'));
  const off = facts.find((f) => project.facts[f] === false);
  if (off) return state('not-applicable', { why: `${id}: ${off} is false` });
  const unknown = facts.find((f) => project.facts[f] !== true);
  if (unknown) return state('undetermined', { ask: `${id}: is ${unknown} true? The project profile does not say.` });
  const said = statements.rows.filter((r) => r.about === row.id || r.about === id);
  if (!said.length) return state('undetermined', { ask: `${id}: who can state how this is done, and what did they look at? Write it in ims/attestations.` });
  const wrong = statements.findings.filter((f) => said.some((r) => r.id === f.id));
  if (wrong.length) return state('gap', { why: wrong.map((f) => `${f.id}: ${f.message}`), records: statements.file });
  return state('attested', { why: `${id}: stated by the ${said.at(-1).role} on ${said.at(-1).on}. Nobody here verified it.`, records: statements.file });
}
const kernelFacts = (project, predicate) => (predicate ? project.kernel.rules.predicateFacts(predicate) : []);

function attestationStates(project, row) {
  const read = readRegister(project, 'attestations', { ims: 'attestations' });
  if (read.unmeasured.length) return new Map(row.controls.map((c) => [c, state('could-not-measure', { why: read.unmeasured })]));
  return new Map(row.controls.map((c) => [c, attestedControl(project, row, c, read)]));
}

function recordStates(project, row, reads) {
  return row.records.map((r) => {
    if (r.artefact) return artefactState(project, r.artefact);
    if (r.ims) return { ...ELEMENTS[r.ims].run(project), element: r.ims };
    const read = readRegister(project, r.register);
    reads.set(r.register, read);
    return { ...registerState(project, read, { name: `registers/${r.register}`, date: r.date }), absent: read.absent === true };
  });
}

/** The controls that the statement of applicability leaves out, with their reason. */
export function excludedControls(project) {
  if (!imsFile(project, 'soa')) return new Map();
  const read = readRegister(project, 'soa', { ims: 'soa' });
  return new Map(read.rows.filter((r) => r.included === false && r.because).map((r) => [r.control, r.because]));
}

/** What is said of one flow: its state, and one for each control that it serves. */
export function flowState(project, row) {
  const whole = (s, controls = null) => ({ id: row.id, title: row.flow, domain: row.domain, ...s, controls: row.controls.map((c) => ({ controlId: c, state: controls?.get(c).state ?? s.state })) });
  const does = applies(row, project.facts);
  if (does === false) return whole(state('not-applicable', { why: `${row.appliesWhen.anyOf.join(' and ')}: false in the project profile` }));
  if (row.controls.length && row.controls.every((c) => project.excluded.has(c))) return whole(state('excluded', { why: row.controls.map((c) => `${c} is left out: ${project.excluded.get(c)}`) }));
  if (row.records.some((r) => r.attestation)) { const each = attestationStates(project, row); return whole(joined([...each.values()]), each); }
  const reads = new Map();
  const own = recordStates(project, row, reads);
  if (does === null && own.every((s) => s.absent)) return whole(state('undetermined', { ask: `Is one of these true: ${row.appliesWhen.anyOf.join(', ')}? The project profile does not say, and there is no record.` }));
  const readable = [...reads.values()].every((r) => !r.absent && !r.undescribed && r.d && Array.isArray(r.rows)) && !own.some((s) => s.state === 'could-not-measure');
  const more = readable ? (row.rules ?? []).flatMap((name) => RULES[name](project, reads, own)) : [];
  return whole(joined([...own, ...more]));
}

/** The project with what the flows need: the facts, the controls and the exclusions. Or { why }. */
export function withFlows(project, { catalogue = CATALOGUE } = {}) {
  const profile = profileOf(project.root);
  if (profile.why) return { why: profile.why };
  return { ...project, catalogue, facts: profile.facts, controls: controlsOf(project.kernel), excluded: excludedControls(project) };
}
