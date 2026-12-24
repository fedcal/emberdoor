/**
 * What waits for a person, and what that person decided (ROADMAP M111). Node standard library only.
 *
 * THE QUEUE is derived, never written:
 *   question   a handoff.v2 on the blackboard addressed to `user`, status awaiting-reply or blocked;
 *   proposal   an adr.v1 on the blackboard with status proposed;
 *   sign-off   a row of the register sign-offs (registers/sign-offs.json).
 * An item's id is a hash of its kind, its place and what it asks. For a sign-off the content of the
 * document is part of it: change one character and the old signature no longer answers.
 *
 * A DECISION is a line of .foundry/decisions.jsonl. `foundry decide` is its only writer and works
 * only in a terminal, where the id is typed back; an agent's shell has none and is refused. The file
 * is on the kernel's protected list, so an agent's write to it is asked. Text that says "approved
 * by the user" anywhere else is never read. This stops an agent that acts in good faith; a program
 * run by the user's own account can always imitate the user, and no local file can prevent that.
 *
 *   readDecisions(root)          { rows, problems }
 *   queue(root, on)              { items, waiting, unmeasured }: every item with its decision, if any
 *   signoffState(item)           waiting | signed | refused | changed | expired
 *   decide(root, id, answer, io) { code, message }
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import { paths } from './foundry.mjs';
import { readRows, rowsFile, checkRows, today } from './registers.mjs';
import { isDate, isFilled, isObject, isPast, normal, valueProblems } from './register-values.mjs';

export const DECISIONS_FILE = 'decisions.jsonl';
const SIGN_OFFS = JSON.parse(fs.readFileSync(new URL('../registers/sign-offs.json', import.meta.url), 'utf8'));
const CHOICES = { proposal: ['accept', 'reject'], 'sign-off': ['sign', 'refuse'], question: null };
const ANSWERABLE = new Set(['awaiting-reply', 'blocked']);
const MAX_DEPTH = 6;
const MAX_TEXT = 2000;

const hash = (...parts) => crypto.createHash('sha256').update(JSON.stringify(parts)).digest('hex');
const itemId = (...parts) => `d-${hash(...parts).slice(0, 10)}`;
/** Text an agent wrote is shown to the person who decides: no control or direction character may alter what they read. */
const clean = (s) => String(s).replace(/[\p{Cc}\p{Cf}\u2028\u2029]+/gu, ' ').trim();
const rel = (root, f) => path.relative(root, f).split(path.sep).join('/');
const PERSON = { type: 'person' };
const sameName = (a, b) => normal(a, PERSON) === normal(b, PERSON);
const personProblem = (name) => (isFilled(name) ? valueProblems(PERSON, name, {})[0]?.message : 'needs the name of a person') ?? null;

export function readDecisions(root) {
  const file = path.join(paths(root).base, DECISIONS_FILE);
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch (e) {
    return e.code === 'ENOENT' ? { rows: [], problems: [] } : { rows: [], problems: [`.foundry/${DECISIONS_FILE} cannot be read (${e.code})`] };
  }
  const rows = [];
  const problems = [];
  text.split(/\r?\n/).forEach((line, i) => {
    if (!line.trim()) return;
    let r = null;
    try { r = JSON.parse(line); } catch { /* reported below */ }
    const ok = isObject(r) && ['id', 'kind', 'subject', 'choice', 'at'].every((k) => typeof r[k] === 'string') && !personProblem(r.by) && (r.expires === undefined || isDate(r.expires));
    if (ok) rows.push(r); else problems.push(`.foundry/${DECISIONS_FILE}:${i + 1} is not a decision with an id, a choice and the name of a person`);
  });
  return { rows, problems };
}

function blackboard(root, unmeasured) {
  const out = [];
  const walk = (dir, depth) => {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { if (e.code !== 'ENOENT') unmeasured.push(`${rel(root, dir)} cannot be read (${e.code})`); return; }
    for (const e of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      const f = path.join(dir, e.name);
      if (e.isDirectory() && depth < MAX_DEPTH) walk(f, depth + 1);
      else if (e.isFile() && e.name.endsWith('.json')) {
        try { out.push([f, JSON.parse(fs.readFileSync(f, 'utf8'))]); } catch (err) { unmeasured.push(`${rel(root, f)} cannot be read as JSON (${err.code ?? 'syntax'})`); }
      }
    }
  };
  walk(paths(root).blackboard, 0);
  return out.filter(([, d]) => isObject(d));
}

function fromBlackboard(root, unmeasured) {
  return blackboard(root, unmeasured).flatMap(([f, d]) => {
    const subject = rel(root, f);
    if (d.schema === 'handoff.v2' && Array.isArray(d.to) && d.to.includes('user') && ANSWERABLE.has(d.status)) {
      const ask = d.requestedAction || d.summary;
      return [{ id: itemId('question', subject, ask), kind: 'question', subject, question: String(ask), from: d.producedBy, since: null, choices: null }];
    }
    if (d.schema === 'adr.v1' && d.status === 'proposed') {
      return [{ id: itemId('proposal', subject, d.title, d.decision), kind: 'proposal', subject, question: `Accept this decision? ${d.title}`, from: d.producedBy, since: isDate(d.date) ? d.date : null, choices: CHOICES.proposal }];
    }
    return [];
  });
}

function fromSignOffs(root, on, unmeasured) {
  const at = rowsFile(root, SIGN_OFFS.id);
  if (at.missing) return [];
  const read = at.file ? readRows(at.file, SIGN_OFFS) : at;
  if (read.error) { unmeasured.push(`register sign-offs: ${read.error}`); return []; }
  const { findings } = checkRows(SIGN_OFFS, read.rows, { on, root, lines: read.lines, emptyBecause: 'x' });
  if (findings.length) unmeasured.push(`register sign-offs has ${findings.length} finding${findings.length === 1 ? '' : 's'}: run foundry register check sign-offs`);
  const broken = new Set(findings.map((f) => f.row));
  return read.rows.flatMap((r, i) => {
    if (broken.has(i + 1)) return [];
    let content;
    try { content = hash(fs.readFileSync(path.join(root, r.file)).toString('base64')); } catch (e) { unmeasured.push(`${r.file} cannot be read (${e.code})`); return []; }
    const subject = path.posix.normalize(r.file.replaceAll('\\', '/'));
    return [{ id: itemId('sign-off', subject, r.question, content), kind: 'sign-off', subject, question: r.question, from: r.preparedBy, since: r.askedOn, choices: CHOICES['sign-off'], reader: r.reader }];
  });
}

export function queue(root, on = today()) {
  if (!fs.existsSync(paths(root).base)) return { items: [], waiting: [], unmeasured: ['this project has no .foundry directory (run foundry init)'] };
  const { rows, problems } = readDecisions(root);
  const unmeasured = [...problems];
  const items = [...fromBlackboard(root, unmeasured), ...fromSignOffs(root, on, unmeasured)].map((raw) => {
    const item = { ...raw, subject: clean(raw.subject), question: clean(raw.question), from: clean(raw.from), ...(raw.reader ? { reader: clean(raw.reader) } : {}) };
    // The last word counts: a later line for the same id replaces an earlier one.
    const decision = rows.filter((r) => r.id === item.id && r.kind === item.kind && !(item.kind === 'sign-off' && sameName(r.by, item.from))).at(-1) ?? null;
    const earlier = rows.some((r) => r.kind === item.kind && r.subject === item.subject && r.id !== item.id);
    return { ...item, decision, expired: Boolean(decision?.expires) && isPast(decision.expires, on), earlier };
  });
  return { items, waiting: items.filter((i) => !i.decision || i.expired), unmeasured };
}

export function signoffState(item) {
  if (item.expired) return 'expired';
  if (item.decision) return item.decision.choice === 'sign' ? 'signed' : 'refused';
  return item.earlier ? 'changed' : 'waiting';
}

/** Every reason an answer cannot be recorded. */
function answerProblems(item, { choose, by, reason, expires }, on) {
  const out = [];
  if (!isFilled(choose)) out.push(`choose one: --choose ${item.choices ? item.choices.join(' | ') : '"your answer"'}`);
  else if (item.choices && !item.choices.includes(choose)) out.push(`--choose must be ${item.choices.join(' or ')}`);
  const who = personProblem(by);
  if (who) out.push(`--by ${who}`);
  if (item.kind === 'sign-off' && isFilled(by) && sameName(by, item.from)) out.push('whoever prepared a document cannot sign it');
  if (['refuse', 'reject'].includes(choose) && !isFilled(reason)) out.push('say why: --reason "..."');
  if (expires !== undefined && (!isDate(expires) || isPast(expires, on))) out.push('--expires must be a day that has not passed, as YYYY-MM-DD');
  if ([choose, by, reason].some((t) => typeof t === 'string' && t.length > MAX_TEXT)) out.push(`an answer is at most ${MAX_TEXT} characters; put a longer one in a document`);
  return out;
}

/** io: { interactive, ask(text) -> Promise<string>, now }. Without a person at a terminal, nothing is recorded. */
export async function decide(root, id, answer, io) {
  const on = today(io.now);
  const { items } = queue(root, on);
  const item = items.find((i) => i.id === id);
  if (!item) return { code: 2, message: `nothing with the id ${JSON.stringify(id)} waits for a decision (see foundry decisions)` };
  const wrong = answerProblems(item, answer, on);
  if (wrong.length) return { code: 2, message: wrong.join('\n') };
  if (!io.interactive) return { code: 2, message: 'a decision is recorded only by a person, in a terminal of their own. An agent must not do this: ask the person to run the command.' };
  const typed = await io.ask(`${item.question}\n  about     ${item.subject}\n  prepared  ${item.from}\n  answer    ${answer.choose}\n  by        ${answer.by}\nType ${id} to record this as your decision: `);
  if (typed.trim() !== id) return { code: 1, message: 'nothing was recorded' };
  if (!queue(root, on).items.some((i) => i.id === id)) return { code: 1, message: 'it changed while you were reading: nothing was recorded. Read it again.' };
  const row = {
    at: (io.now ?? new Date()).toISOString(), id, kind: item.kind, subject: item.subject, question: item.question, choice: answer.choose, by: answer.by.trim(),
    ...(isFilled(answer.reason) ? { reason: answer.reason } : {}), ...(answer.expires ? { expires: answer.expires } : {}),
  };
  const file = path.join(paths(root).base, DECISIONS_FILE);
  let last = '';
  try {
    if (fs.lstatSync(file).isSymbolicLink()) return { code: 2, message: `.foundry/${DECISIONS_FILE} is a link: nothing was recorded` };
    last = fs.readFileSync(file, 'utf8');
  } catch (e) { if (e.code !== 'ENOENT') throw e; }
  fs.appendFileSync(file, `${last && !last.endsWith('\n') ? '\n' : ''}${JSON.stringify(row)}\n`);
  return { code: 0, message: `recorded in .foundry/${DECISIONS_FILE}` };
}
