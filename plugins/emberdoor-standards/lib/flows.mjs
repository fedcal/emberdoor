/**
 * The state of each flow of data/flows.json: what the work left behind, for the controls the flow serves. The states and
 * their exit codes stand in flow-state.mjs. A register that no enabled plugin describes is "could-not-measure": the flow
 * was not looked at, and nobody may read that as a pass. Node standard library only.
 */
import path from 'node:path';
import { profileOf } from './adopted.mjs';
import { artefactState } from './artefacts.mjs';
import { excludedControls } from './annex.mjs';
import { RULES } from './flow-rules.mjs';
import { joined, registerState, state } from './flow-state.mjs';
import { ELEMENTS } from './ims-elements.mjs';
import { readRegister } from './kernel.mjs';
import { TRACES } from './sdlc.mjs';
import { siblingPlugin } from './siblings.mjs';
import { CATALOGUE, PLUGIN_ROOT, readJson } from './standards-catalogue.mjs';

export const FLOWS = path.join(PLUGIN_ROOT, 'data', 'flows.json');
const OBSERVABLE = ['full', 'partial', 'none'];
const RECORDS = ['register', 'ims', 'artefact', 'attestation', 'trace'];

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
    ...(r.records ?? []).filter((x) => x.trace && !Object.hasOwn(TRACES, x.trace)).map((x) => `the trace ${x.trace} does not exist`),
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

/** The same day one year later. A statement holds that long at most, also when it gives itself more. */
const yearAfter = (day) => `${Number(day.slice(0, 4)) + 1}${day.slice(4)}`;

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
  const last = said.map((r) => r.on).sort().at(-1);
  if (yearAfter(last) < project.on) return state('gap', { why: `${id}: said on ${last}, more than a year ago. Ask the person again.`, records: statements.file });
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
    if (r.trace) return Object.hasOwn(TRACES, r.trace) ? TRACES[r.trace](project) : state('could-not-measure', { why: `the trace ${r.trace} does not exist` });
    if (r.artefact) return artefactState(project, r.artefact);
    if (r.ims) return { ...ELEMENTS[r.ims].run(project), element: r.ims };
    const read = readRegister(project, r.register);
    reads.set(r.register, read);
    return { ...registerState(project, read, { name: `registers/${r.register}`, date: r.date }), absent: read.absent === true };
  });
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
  const whole = { ...project, catalogue, facts: profile.facts, controls: controlsOf(project.kernel) };
  return { ...whole, excluded: excludedControls(whole) };
}
