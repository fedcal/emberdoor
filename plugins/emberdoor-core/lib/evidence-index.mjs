/**
 * The records some work needs, and which are there (ROADMAP M113, evidence-index.v1). Node standard library only.
 *
 *   evidenceIndexProblems(doc)          the rules that tie two fields together; the schema has the others.
 *   rollupOf(rows)                      evidence-complete, or evidence-incomplete when a row is still open.
 *   readIndex(file)                     { doc, problems }; throws when there is no index to read.
 *   indexFindings(doc, root)            { findings, unmeasured, bare }: each file a row names, held against its
 *                                       fingerprint. `bare` are those there with none, so only their presence is known.
 *   planPack(root, {engagement, period, on})  { code, rows, openDecisions } or { code, findings, unmeasured } when none can be made.
 *   writePack(out, root, plan, on)      the copies, read-only, and index.json. All of it or nothing.
 *   strangers(dir, doc)                 the files of a pack that its index does not name.
 *
 * It says which records exist. Whether one is right, or enough, is for the people it names.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadSchema, paths, validate } from './emberdoor.mjs';
import { readText } from './read-whole.mjs';
import { isFilled, isObject, valueProblems } from './register-values.mjs';
import { fingerprint, readWorkpaper, verifyWorkpaper } from './workpaper.mjs';

const SCHEMAS = fileURLToPath(new URL('../schemas/', import.meta.url));
export const STATES = Object.freeze(['present', 'missing', 'stale', 'attested', 'undetermined', 'not-applicable', 'could-not-measure']);
const SETTLED = ['present', 'attested', 'not-applicable'];
const WITH_FILE = ['present', 'stale', 'attested'];
const WITH_QUESTION = ['missing', 'undetermined', 'could-not-measure'];
/** REQ-CONS-IND-018. Nobody writes it in other words, so a reader finds the same limit in every index. */
export const { statement: STATEMENT } = JSON.parse(fs.readFileSync(new URL('../data/claim-rules.json', import.meta.url), 'utf8'));

export const rollupOf = (rows) => (rows.every((r) => SETTLED.includes(r.state)) ? 'evidence-complete' : 'evidence-incomplete');

function rowProblems(r, at) {
  const out = [];
  if (WITH_FILE.includes(r.state) && !isFilled(r.path)) out.push(`${at}/path: a record that is ${r.state} names its file`);
  if (WITH_QUESTION.includes(r.state) && !isFilled(r.ask)) out.push(`${at}/ask: a record that is ${r.state} says what to ask, and whom`);
  if (r.state === 'attested') {
    if (!isFilled(r.attestedBy) || valueProblems({ type: 'person' }, r.attestedBy, {}).length) out.push(`${at}/attestedBy: names the person who attested it`);
    if (!isFilled(r.attestedOn)) out.push(`${at}/attestedOn: has the day it was attested`);
  } else if (isFilled(r.attestedBy) || isFilled(r.attestedOn)) out.push(`${at}/attestedBy: only for a record that is attested`);
  return out;
}

export function evidenceIndexProblems(doc) {
  const rows = Array.isArray(doc?.rows) ? doc.rows.filter(isObject) : [];
  const out = rows.flatMap((r, i) => rowProblems(r, `#/rows/${i}`));
  rows.forEach((r, i) => { if (rows.findIndex((o) => o.record === r.record) < i) out.push(`#/rows/${i}/record: is there twice`); });
  if (rows.length === doc?.rows?.length && doc.rollup !== rollupOf(rows)) out.push(`#/rollup: is ${rollupOf(rows)} by its rows`);
  if (doc?.statement !== STATEMENT) out.push('#/statement: is not the fixed statement, letter for letter');
  return out;
}

export function readIndex(file) {
  let doc;
  const text = readText(file);
  try { doc = JSON.parse(text.replace(/^\uFEFF/, '')); } catch { throw new Error('is not JSON'); }
  if (doc?.schema !== 'evidence-index.v1') throw new Error('is not an evidence-index.v1');
  return { doc, problems: [...validate(loadSchema('evidence-index.v1', SCHEMAS).schema, doc), ...evidenceIndexProblems(doc)] };
}

export function indexFindings(doc, root) {
  const findings = [];
  const unmeasured = [];
  const bare = [];
  for (const r of doc.rows.filter((x) => isFilled(x.path))) {
    const now = fingerprint(root, r.path);
    if (now.problem) (now.unread ? unmeasured : findings).push(`${r.path} ${now.problem}`);
    else if (!r.sha256) bare.push(r.path);
    else if (now.sha256 !== r.sha256) findings.push(`${r.path} changed after the index was made`);
  }
  return { findings, unmeasured, bare };
}

function tryWorkpaper(file) {
  try { return readWorkpaper(file); } catch (e) { return { doc: null, problems: [e.code ? 'it cannot be read' : e.message] }; }
}

/** Every workpaper kept for the engagement, or the first reason why the list is not whole. */
function workpapersOf(root, { engagement, period }) {
  const dir = path.join(paths(root).base, 'workpapers');
  const names = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort() : [];
  const papers = [];
  for (const name of names) {
    const { doc, problems } = tryWorkpaper(path.join(dir, name));
    if (problems.length) return { why: `the workpaper ${name} cannot be used, so the pack could leave something out: ${problems[0]}` };
    if (doc.engagement === engagement && (!period || doc.period === period)) papers.push({ doc, rel: path.relative(root, path.join(dir, name)).split(path.sep).join('/') });
  }
  return papers.length ? { papers } : { why: `no workpaper is kept for the engagement ${engagement}${period ? ` and the period ${period}` : ''}: an empty pack is not a clean pack` };
}

/** What the pack would hold: each file once, with every workpaper that names it. */
function rowsOf(root, papers) {
  const rows = new Map();
  const failed = [];
  const add = (rel, doc, more = {}) => {
    const file = fingerprint(root, rel);
    if (file.problem) { failed.push({ rel, message: `${doc.id} names ${rel}, which ${file.problem}` }); return; }
    const had = rows.get(rel);
    rows.set(rel, {
      record: rel, state: 'present', path: `files/${rel}`, sha256: file.sha256, ask: null, ownerRole: doc.department, owner: null, attestedBy: null, attestedOn: null,
      ...had, ...more, references: [...new Set([...(had?.references ?? []), doc.id])],
    });
  };
  for (const { doc, rel } of papers) {
    const r = doc.professionalReview;
    for (const x of doc.inputs) add(x.path, doc);
    add(doc.body, doc, r.status === 'reviewed' ? { state: 'attested', attestedBy: r.reviewer, attestedOn: r.date } : {});
    add(rel, doc);
  }
  return { rows: [...rows.values()], failed };
}

const waiting = ({ doc: { id, professionalReview: r } }) => {
  if (r.status === 'rejected') return [`${id}: was rejected by ${r.reviewer}`];
  return r.required && r.status !== 'reviewed' ? [`${id}: waits for the review of ${r.reviewerRole}`] : [];
};

export function planPack(root, { engagement, period, on }) {
  const { papers, why } = workpapersOf(root, { engagement, period });
  if (why) return { code: 2, findings: [], unmeasured: [why] };
  const { rows, failed } = rowsOf(root, papers);
  const checked = papers.map(({ doc }) => ({ id: doc.id, ...verifyWorkpaper(doc, { root, on }) }));
  const all = (key) => checked.flatMap((c) => c[key].map((m) => `${c.id}: ${m}`));
  const findings = all('findings');
  const unread = all('unmeasured');
  // A file that the check of the workpaper has already named is not named twice.
  const unmeasured = [...unread, ...failed.filter((f) => ![...findings, ...unread].some((m) => m.includes(f.rel))).map((f) => f.message)];
  // Elsewhere a finding wins over what could not be measured. Here REQ-CONS-FIN-006 (3) asks for 2 when an input is missing.
  const gone = papers.some(({ doc }) => doc.inputs.some((i) => fingerprint(root, i.path).absent));
  if (findings.length || unmeasured.length) return { code: findings.length && !gone ? 1 : 2, findings, unmeasured };
  return { code: 0, rows, openDecisions: papers.flatMap(waiting), papers: papers.length };
}

export function writePack(out, root, plan, on) {
  const folder = `${out}.part-${process.pid}`;
  fs.mkdirSync(path.dirname(folder), { recursive: true });
  fs.mkdirSync(folder);
  try {
    for (const r of plan.rows) {
      const to = path.join(folder, ...r.path.split('/'));
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.copyFileSync(fingerprint(root, r.record).file, to, fs.constants.COPYFILE_EXCL);
      fs.chmodSync(to, 0o444);
      if (fingerprint(folder, r.path).sha256 !== r.sha256) throw new Error(`${r.record} changed while the pack was made`);
    }
    const doc = {
      schema: 'evidence-index.v1', producedBy: 'evidence-pack', pack: null, packVersion: null, facts: [], openDecisions: plan.openDecisions,
      rows: plan.rows, rollup: rollupOf(plan.rows), hidden: [], statement: STATEMENT, generatedOn: on,
    };
    fs.writeFileSync(path.join(folder, 'index.json'), `${JSON.stringify(doc, null, 2)}\n`, { flag: 'wx', mode: 0o444 });
    fs.renameSync(folder, out);
  } catch (e) { fs.rmSync(folder, { recursive: true, force: true }); throw e; }
}

export function strangers(dir, doc) {
  const known = new Set(['index.json', ...doc.rows.map((r) => r.path)]);
  const walk = (rel) => fs.readdirSync(path.join(dir, rel), { withFileTypes: true }).flatMap((e) => {
    const at = rel ? `${rel}/${e.name}` : e.name;
    return e.isDirectory() ? walk(at) : [at];
  });
  return walk('').filter((f) => !known.has(f));
}
