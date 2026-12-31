/**
 * The nine elements that the ISO management system standards share (ROADMAP 4.14.2), each one read from a single record,
 * whatever number of standards a project adopted. Every function takes a project (kernel.mjs) and gives a state
 * (flow-state.mjs). Names and descriptions are ours: the clause numbers were not read in a standard. Node standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { adoptedIn, profileOf } from './adopted.mjs';
import { joined, registerState, state } from './flow-state.mjs';
import { bullets, heldOn, isFilledIn, markdownIn, notTracked, readDocument, sections, wrongHeader } from './ims-documents.mjs';
import { imsFile, readRegister } from './kernel.mjs';
import { CATALOGUE, readJson } from './standards-catalogue.mjs';

const own = (project, file, register = file) => { const read = readRegister(project, register, { ims: file }); return { read, state: registerState(project, read, { name: `ims/${file}` }) }; };
const shown = (project, file) => path.relative(project.root, file).split(path.sep).join('/');
const gap = (why, records) => state('gap', { why, records });
const unread = (why) => state('could-not-measure', { why });
const measured = (part) => part.state !== 'could-not-measure';

/** The adopted management system standards, by the profile of the project. */
export function adoptedSystems(project) {
  const profile = profileOf(project.root);
  if (profile.why || profile.absent) return { why: profile.why ?? `${shown(project, profile.file)} is not there, so nothing says what the project adopted` };
  const { value, why } = readJson(CATALOGUE);
  if (why) return { why };
  const rows = adoptedIn(value.rows, profile.facts).filter((r) => r.class.value === 'mss');
  return { facts: rows.map((r) => r.adopts), names: rows.map((r) => r.number) };
}

function scope(project) {
  const { read, state: kept } = own(project, 'ims', 'ims-scope');
  if (kept.state !== 'evidence-complete') return kept;
  const { facts, why } = adoptedSystems(project);
  if (why) return joined([kept, unread(why)]);
  const named = new Set(read.rows.flatMap((r) => r.standards));
  const lacking = facts.filter((f) => !named.has(f)).map((f) => `the profile adopts ${f.slice(7)}, and the scope does not name it`);
  const extra = [...named].filter((f) => !facts.includes(f)).map((f) => `the scope names ${f.slice(7)}, which the profile does not adopt as a management system`);
  return joined([kept, ...[...lacking, ...extra].map((w) => gap(w))]);
}

/** Policy files: those in ims/policies, and those the scope points at. */
function policyFiles(project) {
  const { read } = own(project, 'ims', 'ims-scope');
  const named = read.rows.flatMap((r) => (Array.isArray(r.policies) ? r.policies : [])).map((f) => path.resolve(project.root, f)).filter((f) => fs.existsSync(f));
  return [...new Set([...markdownIn(path.join(project.ims, 'policies')), ...named])];
}

function headers(project, files) {
  return files.map((file) => {
    const { head, why } = readDocument(project.kernel, file);
    if (why) return unread(why);
    const wrong = wrongHeader(head, project.on).map((w) => `${shown(project, file)} ${w}`);
    return wrong.length ? gap(wrong, file) : state('evidence-complete', { records: file });
  });
}

function policies(project) {
  const files = policyFiles(project);
  return files.length ? joined(headers(project, files)) : gap('no policy: ims/policies holds no document, and the scope points at none');
}

const risks = (project) => registerState(project, readRegister(project, 'enterprise-risks'), { name: 'registers/enterprise-risks' });

/** One list of objectives: the register of the company when it keeps one, else the one of the system. */
function objectives(project) {
  const company = readRegister(project, 'objectives');
  const system = imsFile(project, 'objectives');
  const keepsCompany = ['json', 'csv'].map((e) => path.join(project.base, 'registers', `objectives.${e}`)).find((f) => fs.existsSync(f));
  if (keepsCompany && system) return gap('two lists of objectives, and nobody can say which one holds: keep registers/objectives or ims/objectives', [keepsCompany, system]);
  if (keepsCompany) return registerState(project, company, { name: 'registers/objectives' });
  return own(project, 'objectives', 'objectives-ims').state;
}

function documents(project) {
  const files = [...new Set([...markdownIn(project.ims), ...policyFiles(project)])];
  if (!files.length) return gap('no written document: ims/ holds no Markdown file');
  const { files: loose, why } = notTracked(project.root, files);
  if (why) return joined([unread(why), ...headers(project, files)]);
  return joined([...headers(project, files), ...loose.map((f) => gap(`${shown(project, f)} is not kept by git, so no version of it can be shown`, f))]);
}

/** The findings about people without the values: a wrong one may hold a name, an address or a number of account. The field is enough to find it. */
const QUIET = {
  'unknown-reference': 'names no row of the register it points at', 'evidence-missing': 'names a file that is not in the project, or that is empty',
  'unknown-field': 'is not a field of this register', expired: 'has passed',
};
function quiet(read) {
  const findings = (read.findings ?? []).map((f) => {
    if (f.message.startsWith('is empty')) return { ...f, message: 'is empty' };
    return { ...f, message: QUIET[f.rule] ?? 'has a value this register cannot take' };
  });
  return { ...read, findings };
}
const ownQuiet = (project, file) => { const read = quiet(readRegister(project, file, { ims: file })); return { read, state: registerState(project, read, { name: `ims/${file}` }) }; };

const letters = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
/** The holders are known by their initials. The same initials are taken for the same person, and anything else is asked. */
const samePerson = (person, holder) => [letters(person), letters(person.trim().split(/[\s.-]+/).map((w) => w.slice(0, 1)).join(''))].includes(letters(holder));

/** What a row of the skills register shows for one competence. That register keeps the evidence, and this record points at it. */
function heldSkill(project, r, held) {
  if (held.unmeasured.length) return unread(held.unmeasured);
  const row = held.rows.find((h) => h.id === r.skill);
  if (!row) return state('gap', { records: held.file }); // the check of the record has named it
  const wrong = held.findings.filter((f) => f.id === row.id).map((f) => `skills-held, ${row.id}: ${f.field ? `${f.field} ` : ''}${f.message}${f.why ? ` (${f.why})` : ''}`);
  if (wrong.length) return gap(wrong, held.file);
  if (readRegister(project, 'skill-holders').rows.some((h) => h.id === row.holder && h.kind === 'agent')) return gap(`${r.id}: ${row.id} is held by an agent, and this record is about people`, held.file);
  if (!samePerson(r.person, row.holder)) return state('undetermined', { ask: `${r.id}: is the person of this row the one that holds ${row.id}? The names differ.`, records: held.file });
  if (row.statedOn > r.checkedOn) return state('undetermined', { ask: `${r.id}: ${row.id} changed on ${row.statedOn}, after somebody looked on ${r.checkedOn}. Does it still show that this person can do it?`, records: held.file });
  return state('evidence-complete', { records: held.file });
}

function competence(project) {
  const { read, state: kept } = ownQuiet(project, 'competence');
  if (!measured(kept)) return kept;
  const elsewhere = read.rows.filter((r) => r.evidenceIn === 'elsewhere');
  const inSkills = read.rows.filter((r) => r.evidenceIn === 'skills-register' && r.skill && r.checkedOn);
  const held = inSkills.length ? quiet(readRegister(project, 'skills-held')) : null;
  return joined([kept, ...inSkills.map((r) => heldSkill(project, r, held)), ...elsewhere.map((r) => state('undetermined', { ask: `${r.id} (${r.role}): who looked at the evidence that is kept outside the project, and does it still show that this person can do it?` }))]);
}

function audits(project) {
  const { read, state: kept } = own(project, 'audit-programme');
  if (!measured(kept) || !read.rows.length) return kept;
  const { rows } = own(project, 'ims', 'ims-scope').read;
  const audited = new Set(read.rows.flatMap((r) => r.standards ?? []));
  const lacking = [...new Set(rows.flatMap((r) => r.standards ?? []))].filter((f) => !audited.has(f));
  return joined([kept, ...lacking.map((f) => gap(`no area is audited against ${f.slice(7)}, which is in the scope`, read.file))]);
}

/** The inputs of a management review, in our own words. Each one must be written about, even if only to say "nothing". */
export const REVIEW_INPUTS = ['Actions of the last review', 'What changed around us', 'Objectives and their results', 'Cases and corrective actions', 'Audit results', 'What interested parties say', 'Risks and opportunities', 'Resources', 'Improvements'];
const ACTION = /^(\S+)\s*\|\s*Owner:\s*([^|<>]+?)\s*\|\s*By:\s*(\d{4}-\d{2}-\d{2})\s*\|\s*\S/;
const nothing = (text) => /^\s*None:\s+\S/.test(text);

/** The ids of the facts of type decision in the memory of the project. */
function decisionFacts(project) {
  const dir = path.join(project.base, 'memory', 'facts');
  if (!fs.existsSync(dir)) return new Set();
  return new Set(fs.readdirSync(dir).filter((f) => f.endsWith('.md')).map((f) => fs.readFileSync(path.join(dir, f), 'utf8'))
    .filter((text) => /^type: decision\s*$/m.test(text)).map((text) => /^id: (\S+)\s*$/m.exec(text)?.[1]).filter(Boolean));
}

function wrongDecisions(text, facts) {
  if (nothing(text)) return [];
  const all = bullets(text);
  if (!all.length) return ['has no decision, and does not say "None:" with the reason'];
  return all.filter((b) => !facts.has(/\bfact-\d{4,}\b/.exec(b)?.[0])).map((b) => `the decision "${b.slice(0, 60)}" names no fact of type decision in the project memory`);
}

function wrongActions(text) {
  if (nothing(text)) return [];
  const all = bullets(text);
  if (!all.length) return ['has no action, and does not say "None:" with the reason'];
  return all.filter((b) => !ACTION.test(b)).map((b) => `the action "${b.slice(0, 60)}" is not written as: item of the tracker | Owner: name | By: day | what`);
}

/** What is wrong in the record of one management review. */
export function wrongReview(body, facts) {
  const found = sections(body);
  const empty = [...REVIEW_INPUTS, 'Decisions', 'Actions'].filter((h) => !isFilledIn(found.get(h)));
  return [
    ...empty.map((h) => `has nothing under "${h}"`),
    ...(empty.includes('Decisions') ? [] : wrongDecisions(found.get('Decisions'), facts)),
    ...(empty.includes('Actions') ? [] : wrongActions(found.get('Actions'))),
  ];
}

function managementReview(project) {
  const files = markdownIn(path.join(project.ims, 'management-reviews'));
  if (!files.length) return gap('no management review: ims/management-reviews holds no record');
  const read = files.map((file) => ({ file, ...readDocument(project.kernel, file) }));
  const broken = read.map((r) => r.why ?? (heldOn(r.head) ? null : `${shown(project, r.file)} does not say when the review was held: heldOn needs a day as YYYY-MM-DD`)).filter(Boolean).map(unread);
  const held = read.filter((r) => heldOn(r.head) && heldOn(r.head) >= project.from && heldOn(r.head) <= project.on);
  if (!held.length) return joined([...broken, gap(`no management review was held from ${project.from} to ${project.on}, as "heldOn" says`, files)]);
  const facts = decisionFacts(project);
  return joined([...broken, ...held.map(({ file, body }) => {
    const wrong = wrongReview(body, facts).map((w) => `${shown(project, file)} ${w}`);
    return wrong.length ? gap(wrong, file) : state('evidence-complete', { records: file });
  })]);
}

/** Items of a tracker with the label "nonconformity", as tracker-operator leaves them on the blackboard. */
function labelledItems(project) {
  const dir = path.join(project.base, 'blackboard');
  const items = [];
  const problems = [];
  const walk = (at) => { for (const e of fs.readdirSync(at, { withFileTypes: true })) { const f = path.join(at, e.name); if (e.isDirectory()) walk(f); else if (e.isFile() && e.name.endsWith('.json')) take(f); } };
  const take = (file) => {
    const { value, why } = readJson(file);
    if (why) { if (/tracker-item/.test(file)) problems.push(why); return; }
    for (const v of [].concat(value)) if (v?.schema === 'tracker-item.v1' && v.labels?.includes('nonconformity')) items.push(v);
  };
  if (fs.existsSync(dir)) walk(dir);
  return { items, problems };
}

function nonconformities(project) {
  const { read, state: kept } = own(project, 'nonconformities');
  const { items, problems } = labelledItems(project);
  const rows = new Map(read.rows.map((r) => [r.item, r]));
  const loose = items.filter((i) => !rows.has(i.sourceId)).map((i) => gap(`${i.sourceId} carries the label "nonconformity" in the tracker, and no row speaks of it`));
  const apart = items.filter((i) => i.state === 'done' && rows.get(i.sourceId)?.state === 'open').map((i) => gap(`${i.sourceId} is done in the tracker and open here`));
  return joined([kept, ...problems.map(unread), ...loose, ...apart]);
}

export const ELEMENTS = Object.freeze({
  I1: { title: 'Context and scope', run: scope },
  I2: { title: 'Leadership and policy', run: policies },
  I3: { title: 'Risks and opportunities', run: risks },
  I4: { title: 'Objectives and planning', run: objectives },
  I5: { title: 'Documents and their control', run: documents },
  I6: { title: 'Competence and awareness', run: competence },
  I7: { title: 'Internal audit', run: audits },
  I8: { title: 'Management review', run: managementReview },
  I9: { title: 'Nonconformities and corrective actions', run: nonconformities },
});
