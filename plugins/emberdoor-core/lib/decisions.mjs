/**
 * What waits for a person, and what that person decided (ROADMAP M111). Node standard library only.
 *
 * THE QUEUE is derived, never written:
 *   question   a handoff.v2 on the blackboard addressed to `user`, status awaiting-reply or blocked;
 *   proposal   an adr.v1 on the blackboard with status proposed;
 *   sign-off   a row of the register sign-offs (registers/sign-offs.json);
 *   run-sheet, pre-authorisation, held-action   a sheet to accept, what its next run asks for, and what one
 *              left undone (lib/unattended/requests.mjs, ROADMAP M136). A pre-authorisation counts only with the
 *              file that `decide` puts in the person's own folder (lib/unattended/store.mjs).
 * An answer holds for its BINDING: kind, place, question, who prepared it, who should read it, the
 * day, and the full SHA-256 of the document (for a proposal or a question: of the whole artifact, and
 * for a question also of every file its hand-over names). The prompt says which files are covered.
 * Change any of them and the old answer no longer counts. The short id is a label for the terminal,
 * a hash of the binding: it is never what an answer is compared by.
 *
 * A DECISION is a line of .emberdoor/decisions.jsonl. `emberdoor decide` is its only writer and works
 * only in a terminal, where the id is typed back; an agent's shell has none and is refused. The file
 * is on the kernel's protected list, so an agent's write to it is asked. Text that says "approved
 * by the user" anywhere else is never read. This stops an agent that acts in good faith; a program
 * run by the user's own account can always imitate the user, and no local file can prevent that.
 *
 *   readDecisions(root)          { rows, problems }
 *   queue(root, on)              { items, waiting, unmeasured }: every item with its decision, if any
 *   answerTo(root, item, on)     the answer that holds for one item, or null: not expired, not changed
 *   signoffState(item)           waiting | signed | refused | changed | expired
 *   decide(root, id, answer, io) { code, message }
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import { paths } from './emberdoor.mjs';
import { entry, readBytes, readText, why } from './read-whole.mjs';
import { confineTarget } from './check-kinds.mjs';
import { agentNames, checkRows, loadDescriptions, readRows, rowsFile, today } from './registers.mjs';
import { keptRegisters } from './register-rows.mjs';
import { ALLOW, HELD, SHEET, queueItems } from './unattended/requests.mjs';
import { grant, granted } from './unattended/store.mjs';
import { clean, instant, isDate, isFilled, isObject, isPast, normal, valueProblems } from './register-values.mjs';

export const DECISIONS_FILE = 'decisions.jsonl';
// Read when first needed: the command line loads this module for every command, and a file that cannot
// be read must fail inside the command that needs it, where the answer is 2.
let loaded;
const signOffs = () => (loaded ??= JSON.parse(fs.readFileSync(new URL('../registers/sign-offs.json', import.meta.url), 'utf8')));
const ALMOST = /(?:^|-)sign-?offs?(?:-|$)/;
const CHOICES = { proposal: ['accept', 'reject'], 'sign-off': ['sign', 'refuse'], question: null, [ALLOW]: ['allow', 'refuse'], [HELD]: ['noted'], [SHEET]: ['accept', 'reject'] };
const ANSWERABLE = new Set(['awaiting-reply', 'blocked']);
const MAX_DEPTH = 6;
const MAX_TEXT = 2000;

const sha256 = (data) => crypto.createHash('sha256').update(data).digest('hex');
const rel = (root, f) => path.relative(root, f).split(path.sep).join('/');
const PERSON = { type: 'person' };
const sameName = (a, b) => normal(a, PERSON) === normal(b, PERSON);
const personProblem = (name, agents) => (isFilled(name) ? valueProblems(PERSON, name, { agents })[0]?.message : 'needs the name of a person') ?? null;

/** What an answer holds for, as one text. Two items or an item and a decision are the same only if all of it is. */
const BOUND = ['kind', 'subject', 'question', 'from', 'reader', 'since', 'sha256', 'files'];
const binding = (x) => JSON.stringify(BOUND.map((k) => (k === 'files' ? x.files?.map((f) => [f.path, f.sha256]) : x[k]) ?? null));

/** The files an answer covers. A null fingerprint is a file that was not read, and the person was told so. */
const isFiles = (v) => Array.isArray(v) && v.every((f) => isObject(f) && typeof f.path === 'string' && (f.sha256 === null || /^[0-9a-f]{64}$/.test(f.sha256)));

function isDecision(r, agents) {
  return isObject(r) && ['id', 'subject', 'question', 'from', 'choice'].every((k) => isFilled(r[k]) && typeof r[k] === 'string')
    && (r.files === undefined || isFiles(r.files))
    && Object.hasOwn(CHOICES, r.kind) && (CHOICES[r.kind]?.includes(r.choice) ?? true)
    && /^[0-9a-f]{64}$/.test(r.sha256) && instant(r.at) !== null && !isDate(r.at)
    && !personProblem(r.by, agents) && (r.expires === undefined || isDate(r.expires));
}

export function readDecisions(root, agents = new Set()) {
  const file = path.join(paths(root).base, DECISIONS_FILE);
  let text;
  try {
    const at = entry(file);
    if (!at) return { rows: [], problems: [] };
    if (at.isSymbolicLink()) return { rows: [], problems: [`.emberdoor/${DECISIONS_FILE} is a link, so it was not read`] };
    text = readText(file);
  } catch (e) { return { rows: [], problems: [`.emberdoor/${DECISIONS_FILE} cannot be read (${why(e)})`] }; }
  const rows = [];
  const problems = [];
  text.split(/\r?\n/).forEach((line, i) => {
    if (!line.trim()) return;
    let r = null;
    try { r = JSON.parse(line); } catch { /* reported below */ }
    if (isDecision(r, agents)) rows.push(r);
    else problems.push(`.emberdoor/${DECISIONS_FILE}:${i + 1} is not a decision with a choice, a time, the fingerprint of what was read and the name of a person`);
  });
  return { rows, problems };
}

/** Every artifact on the blackboard as [subject, artifact]. What cannot be read is said, never skipped. */
function blackboard(root, unmeasured) {
  const out = [];
  const say = (f, what) => unmeasured.push(`${clean(rel(root, f))} ${what}`);
  const readFile = (f) => {
    let doc;
    try { doc = JSON.parse(readText(f).replace(/^\uFEFF/, '')); } catch (e) { say(f, `cannot be read as JSON (${e instanceof SyntaxError ? 'syntax' : why(e)})`); return; }
    // blackboard_write stores several artifacts of one agent as a list.
    const all = Array.isArray(doc) ? doc.map((d, i) => [`${rel(root, f)}#${i}`, d]) : [[rel(root, f), doc]];
    if (!all.every(([, d]) => isObject(d))) say(f, 'holds something that is not an artifact');
    out.push(...all.filter(([, d]) => isObject(d)));
  };
  const walk = (dir, depth) => {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { say(dir, `cannot be read (${why(e)})`); return; }
    for (const e of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      const f = path.join(dir, e.name);
      if (e.isSymbolicLink()) say(f, 'is a link, which is not followed');
      else if (e.isDirectory()) { if (depth < MAX_DEPTH) walk(f, depth + 1); else say(f, 'is nested too deep to be read'); }
      else if (/\.json$/i.test(e.name)) readFile(f);
    }
  };
  const base = paths(root).blackboard;
  try {
    const at = entry(base);
    if (at?.isSymbolicLink()) say(base, 'is a link, which is not followed');
    else if (at) walk(base, 0);
  } catch (e) { say(base, `cannot be read (${why(e)})`); }
  return out;
}

const forThePerson = (to) => [].concat(to ?? []).some((x) => typeof x === 'string' && x.trim().toLowerCase() === 'user');

/** The files a hand-over names, each with the fingerprint of its content, or with why it has none. */
function namedFiles(root, artifacts) {
  const names = [].concat(artifacts ?? []).map((a) => (isObject(a) ? a.path : a));
  return [...new Set(names)].map((raw) => {
    const inside = confineTarget(raw);
    if (!inside) return { path: clean(raw), sha256: null, problem: 'is not a path inside the project, so it was not read' };
    const file = { path: clean(inside) };
    try { return { ...file, sha256: sha256(readBytes(path.join(root, inside))) }; } catch (e) { return { ...file, sha256: null, problem: `cannot be read (${why(e)})` }; }
  });
}

function fromBlackboard(root, unmeasured) {
  return blackboard(root, unmeasured).flatMap(([subject, d]) => {
    const base = { subject, from: d.producedBy, sha256: sha256(JSON.stringify(d)) };
    if (d.schema === 'handoff.v2' && forThePerson(d.to) && ANSWERABLE.has(d.status)) {
      const files = namedFiles(root, d.artifacts);
      return [{ ...base, kind: 'question', question: d.requestedAction || d.summary, since: null, choices: null, ...(files.length ? { files } : {}) }];
    }
    if (d.schema === 'adr.v1' && d.status === 'proposed') {
      return [{ ...base, kind: 'proposal', question: `Accept this decision? ${d.title}`, since: isDate(d.date) ? d.date : null, choices: CHOICES.proposal }];
    }
    return [];
  });
}

/**
 * What is in .emberdoor/registers and may hold signatures nobody reads: anything that is not a register, as
 * `register check` says too, and a register named almost like this one that no plugin describes.
 */
function misplaced(root) {
  const { ids, strange } = keptRegisters(root);
  const like = ids.filter((id) => id !== signOffs().id && ALMOST.test(id));
  const { registers } = like.length ? loadDescriptions({ root }) : {};
  return [...strange.filter((s) => s.name !== '.emberdoor/registers').map((s) => `.emberdoor/registers/${clean(s.name)} ${s.message}`),
    ...like.filter((id) => !registers.has(id)).map((id) => `.emberdoor/registers/${path.basename(rowsFile(root, id).file ?? id)} is not a register that is known here: signatures are read from ${signOffs().id}.json or .csv`)];
}

function fromSignOffs(root, on, unmeasured) {
  unmeasured.push(...misplaced(root));
  const at = rowsFile(root, signOffs().id);
  if (at.missing) return [];
  const read = at.file ? readRows(at.file, signOffs()) : at;
  if (read.error) { unmeasured.push(`register sign-offs: ${read.error}`); return []; }
  const { findings, unmeasured: unsure } = checkRows(signOffs(), read.rows, { on, root, lines: read.lines, emptyBecause: 'x' });
  if (findings.length) unmeasured.push(`register sign-offs has ${findings.length} finding${findings.length === 1 ? '' : 's'}: run emberdoor register check sign-offs`);
  unmeasured.push(...unsure.map((u) => `register sign-offs: ${u}`));
  const broken = new Set(findings.map((f) => f.row));
  return read.rows.flatMap((r, i) => {
    if (broken.has(i + 1)) return [];
    let content;
    try { content = sha256(readBytes(path.join(root, r.file))); } catch (e) { unmeasured.push(`${clean(r.file)} cannot be read (${why(e)})`); return []; }
    const subject = path.posix.normalize(r.file.replaceAll('\\', '/'));
    return [{ kind: 'sign-off', subject, sha256: content, question: r.question, from: r.preparedBy, since: r.askedOn, choices: CHOICES['sign-off'], reader: r.reader }];
  });
}

/** The person sees the cleaned text, so the cleaned text is what the answer is bound to. */
const asShown = (raw) => ({ ...raw, subject: clean(raw.subject), question: clean(raw.question), from: clean(raw.from), ...(raw.reader ? { reader: clean(raw.reader) } : {}) });

/** A permission counts where its file is, and that file is on one computer, for one folder, until it is used. */
const counts = (root, item, answer) => item.kind !== ALLOW || answer.choice !== 'allow' || granted(root, runOf(item), item.sha256)?.at === answer.at;
const runOf = (item) => / run (\S+), action /.exec(item.subject)?.[1];

/** The last word counts: a later line for the same thing replaces an earlier one. */
const answerIn = (rows, item) => rows.filter((r) => binding(r) === binding(item) && !(item.kind === 'sign-off' && sameName(r.by, item.from))).at(-1) ?? null;

export function answerTo(root, raw, on = today()) {
  const named = agentNames({ root });
  if (named.problems.length) return null; // a name cannot be told from that of an agent
  const { rows, problems } = readDecisions(root, named.agents);
  if (problems.length) return null; // a line that cannot be read may be the one that took it back
  const found = answerIn(rows, asShown(raw));
  return found && !(found.expires && isPast(found.expires, on)) && counts(root, raw, found) ? found : null;
}

export function queue(root, on = today()) {
  if (!fs.existsSync(paths(root).base)) return { items: [], waiting: [], unmeasured: ['this project has no .emberdoor directory (run emberdoor init)'] };
  const named = agentNames({ root });
  const { rows, problems } = readDecisions(root, named.agents);
  const unmeasured = [...problems, ...named.problems.map((p) => `the names of the agents in ${clean(path.relative(root, p.file))} ${p.message}`)];
  const items = [...fromBlackboard(root, unmeasured), ...fromSignOffs(root, on, unmeasured), ...queueItems(root, unmeasured)].map((raw) => {
    const item = asShown(raw);
    const bound = binding(item);
    const last = answerIn(rows, item);
    const decision = last && counts(root, item, last) ? last : null;
    const earlier = rows.some((r) => r.kind === item.kind && r.subject === item.subject && binding(r) !== bound);
    return { id: `d-${sha256(bound).slice(0, 10)}`, ...item, decision, expired: Boolean(decision?.expires) && isPast(decision.expires, on), earlier };
  });
  const waiting = items.filter((i) => !i.decision || i.expired);
  // Once a person answered knowing that a file was not read, it is not said again: when it can be read, the question waits again.
  for (const i of waiting) unmeasured.push(...(i.files ?? []).filter((f) => f.problem).map((f) => `${f.path}, named by ${i.subject}, ${f.problem}`));
  return { items, waiting, unmeasured };
}

export function signoffState(item) {
  if (item.expired) return 'expired';
  if (item.decision) return item.decision.choice === 'sign' ? 'signed' : 'refused';
  return item.earlier ? 'changed' : 'waiting';
}

/** Every reason an answer cannot be recorded. */
function answerProblems(item, { choose, by, reason, expires }, on, agents) {
  const out = [];
  if (!isFilled(choose)) out.push(`choose one: --choose ${item.choices ? item.choices.join(' | ') : '"your answer"'}`);
  else if (item.choices && !item.choices.includes(choose)) out.push(`--choose must be ${item.choices.join(' or ')}`);
  const who = personProblem(by, agents);
  if (who) out.push(`--by ${who}`);
  if (item.kind === 'sign-off' && isFilled(by) && sameName(by, item.from)) out.push('whoever prepared a document cannot sign it');
  if (['refuse', 'reject'].includes(choose) && !isFilled(reason)) out.push('say why: --reason "..."');
  if (item.kind === ALLOW && choose === 'allow' && expires === undefined) out.push('say until which day it holds: --expires YYYY-MM-DD');
  if (expires !== undefined && (!isDate(expires) || isPast(expires, on))) out.push('--expires must be a day that has not passed, as YYYY-MM-DD');
  if ([choose, by, reason].some((t) => typeof t === 'string' && t.length > MAX_TEXT)) out.push(`an answer is at most ${MAX_TEXT} characters; put a longer one in a document`);
  return out;
}

/** Everything that will be recorded, as the person reads it before typing the id. */
function question(item, answer) {
  const lines = [['about', item.subject], ['prepared', item.from], ['since', item.since], ['for', item.reader], ['sha256', item.sha256],
    ['answer', answer.choose], ['reason', answer.reason], ['expires', answer.expires], ['by', answer.by]];
  return `${item.question}\n${lines.filter(([, v]) => isFilled(v)).map(([k, v]) => `  ${k.padEnd(9)} ${v}\n`).join('')}${covered(item)}Type ${item.id} to record this as your decision: `;
}

/** Which files the answer holds for. A signature is about one file, and its fingerprint is already on the screen. */
function covered({ kind, files }) {
  if (kind === 'sign-off') return '';
  if (!files) return 'This question names no file. The content of any file it speaks of is not covered by your answer: for that, ask for a sign-off.\n';
  return `Your answer holds for these files as they are now:\n${files.map((f) => `  ${f.path}  ${f.sha256 ?? 'not read: your answer does not cover it'}\n`).join('')}Any other file it speaks of is not covered.\n`;
}

function record(root, row) {
  const file = path.join(paths(root).base, DECISIONS_FILE);
  const refuse = (what) => ({ code: 2, message: `.emberdoor/${DECISIONS_FILE} ${what}: nothing was recorded` });
  try {
    const at = entry(file);
    if (at?.isSymbolicLink()) return refuse('is a link');
    const last = at ? readText(file) : '';
    fs.appendFileSync(file, `${last && !last.endsWith('\n') ? '\n' : ''}${JSON.stringify(row)}\n`);
  } catch (e) { return refuse(`cannot be read and written (${why(e)})`); }
  return { code: 0, message: `recorded in .emberdoor/${DECISIONS_FILE}` };
}

/** io: { interactive, ask(text) -> Promise<string>, now }. Without a person at a terminal, nothing is recorded. */
export async function decide(root, id, given, io) {
  const on = today(io.now);
  const look = io.queue ?? (() => queue(root, on));
  const found = look().items.filter((i) => i.id === id);
  if (!found.length) return { code: 2, message: `nothing with the id ${JSON.stringify(id)} waits for a decision (see emberdoor decisions)` };
  if (found.length > 1) return { code: 2, message: `two things have the id ${id}, so it cannot say which one you mean: change the text of one of them` };
  const [item] = found;
  const { agents, problems } = agentNames({ root });
  if (problems.length) return { code: 2, message: `the names of the agents could not be read, so a name cannot be told from theirs: ${problems.map((p) => p.file).join(', ')}` };
  const wrong = answerProblems(item, given, on, agents);
  if (wrong.length) return { code: 2, message: wrong.join('\n') };
  if (!io.interactive) return { code: 2, message: 'a decision is recorded only by a person, in a terminal of their own. An agent must not do this: ask the person to run the command.' };
  const answer = Object.fromEntries(Object.entries(given).map(([k, v]) => [k, clean(v)]));
  const typed = await io.ask(question(item, answer));
  if (typed.trim() !== id) return { code: 1, message: 'nothing was recorded' };
  if (!look().items.some((i) => binding(i) === binding(item))) return { code: 1, message: 'it changed while you were reading: nothing was recorded. Read it again.' };
  const at = (io.now ?? new Date()).toISOString();
  const kept = record(root, {
    at, id, ...Object.fromEntries(BOUND.filter((k) => item[k]).map((k) => [k, item[k]])),
    ...(item.files ? { files: item.files.map((f) => ({ path: f.path, sha256: f.sha256 })) } : {}), choice: answer.choose, by: answer.by,
    ...(answer.reason ? { reason: answer.reason } : {}), ...(answer.expires ? { expires: answer.expires } : {}),
  });
  if (item.kind !== ALLOW || answer.choose !== 'allow' || kept.code !== 0) return kept;
  try { grant(root, runOf(item), item.sha256, at); return kept; } catch (e) {
    return { code: 2, message: `the answer was recorded, but the permission could not be kept in your own folder (${clean(e.message)}), so it does not count` };
  }
}
