/**
 * Prepared work and the files behind it (ROADMAP M113, workpaper.v1). Node standard library only.
 *
 *   workpaperProblems(doc)              the rules that tie two fields together; the schema has the others.
 *   needsReview(doc)                    why a professional must review it, or null.
 *   readWorkpaper(file)                 { doc, problems }; throws when there is no workpaper to read.
 *   fingerprint(root, path)             { sha256 } or { problem }, `unread` when the file is there and cannot be read, `absent` when it is not.
 *   verifyWorkpaper(doc, { root, on })  { findings, unmeasured } about the files, the notice and the days.
 *   keepWorkpaper(root, doc)            writes it to the state folder, where git keeps it. Never over another one.
 *
 * A verified workpaper is made from the files it names. Whether what it says is right is not looked at.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { confineTarget } from './check-kinds.mjs';
import { loadSchema, paths, validate } from './emberdoor.mjs';
import { ENGAGEMENT_ID, readEngagement } from './engagement.mjs';
import { readBytes, readText, why } from './read-whole.mjs';
import { agentSlug, isDate, isFilled, isObject, valueProblems } from './register-values.mjs';
import { actIds, missingNotices } from './reserved-acts.mjs';
import { safeWrite } from './safe-write.mjs';

const SCHEMAS = fileURLToPath(new URL('../schemas/', import.meta.url));
/** Readers who are neither the user nor somebody the user pays for advice. */
const OUTSIDE = ['counterparty', 'authority', 'public'];
const ANSWERED = ['reviewed', 'rejected'];
const list = (v) => (Array.isArray(v) ? v : []);

export function needsReview(doc) {
  if (isFilled(doc.reservedAct)) return `the work comes near the reserved act ${doc.reservedAct}`;
  const reader = list(doc.intendedUsers).find((u) => OUTSIDE.includes(u));
  return reader ? `it will be read by: ${reader}` : null;
}

/** Entries whose `field` was already used, as pointers. */
const twice = (rows, name, field) => list(rows).flatMap((r, i, all) => (all.findIndex((o) => o?.[field] === r?.[field]) < i ? [`#/${name}/${i}/${field}: is there twice`] : []));

function reviewProblems(doc) {
  const r = isObject(doc.professionalReview) ? doc.professionalReview : {};
  const at = '#/professionalReview';
  const out = [];
  const reason = needsReview(doc);
  if (reason && r.required !== true) out.push(`${at}/required: must be true: ${reason}`);
  if ((r.required || r.status !== 'not-requested') && !isFilled(r.reviewerRole)) out.push(`${at}/reviewerRole: says which profession must review the work`);
  if (ANSWERED.includes(r.status)) {
    if (!isFilled(r.reviewer)) out.push(`${at}/reviewer: a ${r.status} workpaper names no reviewer`);
    if (!isFilled(r.date)) out.push(`${at}/date: a ${r.status} workpaper has no day`);
    else if (isDate(r.date) && isDate(doc.preparedOn) && r.date < doc.preparedOn) out.push(`${at}/date: is before the day the work was prepared`);
  } else if (isFilled(r.reviewerStatement)) out.push(`${at}/reviewerStatement: nobody has reviewed the work yet`);
  if (isFilled(r.reviewer)) {
    if (valueProblems({ type: 'person' }, r.reviewer, {}).length) out.push(`${at}/reviewer: is not the name of a person`);
    else if (typeof doc.producedBy === 'string' && agentSlug(r.reviewer) === agentSlug(doc.producedBy)) out.push(`${at}/reviewer: is who prepared this work`);
  }
  if (doc.reliance === 'reviewed-by-named-professional' && r.status !== 'reviewed') out.push('#/reliance: says a professional reviewed the work, and the status is not "reviewed"');
  return out;
}

export function workpaperProblems(doc) {
  if (!isObject(doc)) return [];
  const out = reviewProblems(doc);
  const reader = list(doc.intendedUsers).find((u) => OUTSIDE.includes(u));
  if (reader && doc.reliance === 'internal-use-only') out.push(`#/reliance: cannot be internal-use-only when it will be read by: ${reader}`);
  if (isFilled(doc.reservedAct) && !actIds().includes(doc.reservedAct)) out.push('#/reservedAct: is not an act of the register (emberdoor notice list)');
  const inside = (p, pointer) => (typeof p === 'string' && !confineTarget(p) ? [`${pointer}: must be a path inside the project, relative to its root`] : []);
  out.push(...inside(doc.body, '#/body'), ...list(doc.inputs).flatMap((x, i) => inside(x?.path, `#/inputs/${i}/path`)));
  out.push(...twice(doc.inputs, 'inputs', 'path'), ...twice(doc.sources, 'sources', 'id'));
  const known = new Set(list(doc.inputs).map((x) => x?.sha256));
  list(doc.computed).forEach((c, i) => { if (!known.has(c?.inputSha256)) out.push(`#/computed/${i}/inputSha256: is the fingerprint of no input`); });
  list(doc.sources).forEach((s, i) => { if (isDate(s?.expires) && isDate(s?.retrieved) && s.expires < s.retrieved) out.push(`#/sources/${i}/expires: is before the day it was read`); });
  return out;
}

export function readWorkpaper(file) {
  let doc;
  const text = readText(file);
  try { doc = JSON.parse(text.replace(/^\uFEFF/, '')); } catch { throw new Error('is not JSON'); }
  if (doc?.schema !== 'workpaper.v1') throw new Error('is not a workpaper.v1');
  return { doc, problems: [...validate(loadSchema('workpaper.v1', SCHEMAS).schema, doc), ...workpaperProblems(doc)] };
}

export function fingerprint(root, given) {
  const rel = confineTarget(given);
  if (!rel) return { problem: 'is not a path inside the project' };
  let real;
  try { real = fs.realpathSync(path.join(root, ...rel.split('/'))); } catch (e) {
    return e.code === 'ENOENT' ? { problem: 'is not there', absent: true } : { problem: `cannot be read (${why(e)})`, unread: true };
  }
  if (!real.startsWith(fs.realpathSync(root) + path.sep)) return { problem: 'leads outside the project' };
  try { return { file: real, sha256: crypto.createHash('sha256').update(readBytes(real)).digest('hex') }; } catch (e) { return { problem: `cannot be read (${why(e)})`, unread: true }; }
}

/** The readers of the whole work, not only those the workpaper names, decide whether a professional must review it. */
function askedByWork(root, doc) {
  if (!ENGAGEMENT_ID.test(doc.engagement ?? '')) return {};
  let work;
  try { work = readEngagement(root, doc.engagement); } catch (e) { return { unread: `the engagement of the workpaper: ${e.message}` }; }
  if (work.problems.length) return { unread: `${doc.engagement} is not a valid engagement: ${work.problems[0]}` };
  const reader = list(work.doc.intendedUsers).find((u) => OUTSIDE.includes(u));
  return reader && !doc.professionalReview.required ? { finding: `${doc.engagement} is for ${reader}, so professionalReview.required must be true` } : {};
}

/** The same as a list of problems, for the check of an artifact that is being kept. */
export const readersProblems = (root, doc) => { const { finding, unread } = askedByWork(root, doc); return [finding, unread].filter(Boolean).map((m) => `#/engagement: ${m}`); };

export function verifyWorkpaper(doc, { root, on }) {
  const findings = [];
  const unmeasured = [];
  const say = (name, r) => (r.unread ? unmeasured : findings).push(`${name} ${r.problem}`);
  for (const input of doc.inputs) {
    const now = fingerprint(root, input.path);
    if (now.problem) say(input.path, now);
    else if (now.sha256 !== input.sha256) findings.push(`${input.path} changed after the work was prepared`);
  }
  const body = fingerprint(root, doc.body);
  if (body.problem) say(doc.body, body);
  else if (doc.reservedAct) {
    try {
      if (missingNotices(readText(body.file), [doc.reservedAct], path.extname(body.file).toLowerCase()).length) findings.push(`${doc.body} does not carry the notice of ${doc.reservedAct} (emberdoor notice stamp)`);
    } catch (e) { unmeasured.push(`${doc.body} is not text, so its notice could not be looked for (${why(e)})`); }
  }
  const { date } = doc.professionalReview;
  if (date && date > on) findings.push('the day of the professional review is in the future');
  if (doc.preparedOn > on) findings.push('the day of preparation is in the future');
  const asked = askedByWork(root, doc);
  if (asked.finding) findings.push(asked.finding);
  if (asked.unread) unmeasured.push(asked.unread);
  return { findings, unmeasured };
}

export function keepWorkpaper(root, doc) {
  const { finding } = askedByWork(root, doc);
  if (finding) throw new Error(finding);
  const file = path.join(paths(root).base, 'workpapers', `${doc.id}.json`);
  const text = `${JSON.stringify(doc, null, 2)}\n`;
  if (fs.existsSync(file)) return fs.readFileSync(file, 'utf8') === text ? { file } : { problem: `${doc.id} is already kept with other content: give the new version its own id` };
  safeWrite(root, file, text, { exclusive: true });
  return { file };
}
