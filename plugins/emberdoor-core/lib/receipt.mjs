/**
 * receipt.v1 (ROADMAP M94): the rules the schema subset cannot express, where receipts are kept,
 * and how acceptance criteria of a requirement.v1 are attached.
 *
 *   receiptProblems(receipt)        cross-field rules, as checkResultProblems() is for check-result.v1
 *   reportableAsDone(receipt)       only `verified` and `accepted` may be reported as done
 *   linkRequirement(receipt, requirement, judgement)   a new receipt with met / unmet / unverified
 *   receiptFile / writeReceipt / readReceipts          `scratch/receipts/<session>/<slot>.json` in the state folder
 *
 * A receipt is rebuilt by a hook (lib/receipt-build.mjs); nothing here lets an agent assert one.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { paths } from './emberdoor.mjs';
import { KINDS } from './stack-data.mjs';

export const RECEIPT_STATES = Object.freeze(['completed', 'verified', 'partly', 'accepted', 'blocked', 'not-verified']);
/** The gate refuses a stop at most this many times in one turn. */
export const MAX_BLOCKS = 2;
const DONE = new Set(['verified', 'accepted']);
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const list = (v) => (Array.isArray(v) ? v : []);
const isKind = (v) => KINDS.includes(v);
const isCriterion = (v) => typeof v === 'string' && /^AC-\d{1,4}$/.test(v);
/** The values of the expected form, and how many others there are: a free text is not repeated in a message. */
function namedOnly(values, isExpected) {
  const expected = values.filter(isExpected);
  const others = values.length - expected.length;
  return [expected.join(', '), others ? `${others} not shown` : ''].filter(Boolean).join(' and ');
}

export const reportableAsDone = (receipt) => DONE.has(receipt?.state) && receiptProblems(receipt).length === 0;

/** Problems with a receipt that validates against the schema; [] when there are none. Never throws. */
export function receiptProblems(r) {
  if (!isObject(r)) return ['#: a receipt is a JSON object'];
  const problems = [];
  const commands = list(r.commands).filter(isObject);
  const acceptance = isObject(r.acceptance) ? r.acceptance : {};
  const limitations = list(r.limitations);
  const requires = list(r.claim?.requires);
  const hasReason = typeof r.reason === 'string' && r.reason.trim() !== '';
  if (r.state === 'blocked' && !hasReason) problems.push('#/reason: a blocked receipt says why it was blocked');
  if (r.state !== 'blocked' && r.reason !== null && r.reason !== undefined) problems.push('#/reason: only a blocked receipt carries a reason');
  if (['not-verified', 'partly'].includes(r.state) && !limitations.length) problems.push(`#/limitations: a ${r.state} receipt says what was not verified`);
  const named = typeof r.acceptedBy === 'string' && r.acceptedBy.trim() !== '';
  if (r.state === 'accepted' && !named) problems.push('#/acceptedBy: an accepted receipt names who accepted it');
  if (r.state !== 'accepted' && r.acceptedBy !== null && r.acceptedBy !== undefined) problems.push('#/acceptedBy: only an accepted receipt names an acceptor');
  if (DONE.has(r.state) || r.state === 'partly') {
    const backed = commands.some((c) => (c.exitCode === 0 || c.provedBy === 'output') && c.startedAfterLastEdit === true && (!requires.length || c.kind === 'check' || requires.includes(c.kind)));
    if (!backed) problems.push(`#/commands: a ${r.state} receipt needs a command of a required kind (${namedOnly(requires, isKind) || 'any'}) that exited 0 after the last edit`);
    if (list(acceptance.unmet).length) problems.push(`#/acceptance/unmet: a ${r.state} receipt has no unmet criterion (${namedOnly(list(acceptance.unmet), isCriterion)})`);
  }
  if (r.acceptance !== undefined && !(typeof acceptance.requirement === 'string' && acceptance.requirement)) {
    problems.push('#/acceptance/requirement: an acceptance block names the requirement.v1 it was attached from; a receipt with none attached has no acceptance block');
  }
  if (list(acceptance.unverified).length && !limitations.length) {
    problems.push(`#/limitations: must not be empty while an acceptance criterion is unverified (${namedOnly(list(acceptance.unverified), isCriterion)})`);
  }
  commands.forEach((c, i) => {
    if (c.tests !== null && c.tests !== undefined && !c.runner) problems.push(`#/commands/${i}/tests: counts need a known runner; for an unknown runner they are null`);
  });
  const ff = isObject(r.failFirst) ? r.failFirst : {};
  if (ff.applies === false && ff.proof !== 'not-applicable') problems.push('#/failFirst/proof: must be "not-applicable" when fail-first does not apply');
  if (ff.applies === true && ff.proof === 'not-applicable') problems.push('#/failFirst/proof: must be "proved" or "no fail-first proof" when fail-first applies');
  if (ff.proof === 'proved' && !ff.testId && !limitations.some((l) => /test id/i.test(String(l)))) {
    problems.push('#/failFirst/testId: a proved fail-first names the test id, or a limitation says the test id could not be read');
  }
  return problems;
}

/**
 * Attach the acceptance criteria of a requirement.v1. Criteria are AC-1..n in document order;
 * one nobody judged is `unverified`, and that is written into `limitations`. An unmet criterion
 * takes a verified or accepted receipt back to `completed`. Returns a new receipt.
 */
export function linkRequirement(receipt, requirement, { met = [], unmet = [] } = {}) {
  if (typeof requirement?.id !== 'string' || !requirement.id) throw new TypeError('linkRequirement: the requirement has no id — acceptance criteria are attached from a requirement.v1, not asserted');
  const ids = list(requirement?.acceptanceCriteria).map((_, i) => `AC-${i + 1}`);
  const isMet = ids.filter((id) => met.includes(id) && !unmet.includes(id));
  const isUnmet = ids.filter((id) => unmet.includes(id));
  const unverified = ids.filter((id) => !isMet.includes(id) && !isUnmet.includes(id));
  const limitations = [...list(receipt.limitations)];
  if (unverified.length) limitations.push(`Acceptance criteria not verified by this receipt: ${unverified.join(', ')}.`);
  const demoted = isUnmet.length > 0 && DONE.has(receipt.state);
  return {
    ...receipt,
    state: demoted ? 'completed' : receipt.state,
    acceptedBy: demoted ? null : receipt.acceptedBy,
    acceptance: { requirement: typeof requirement?.id === 'string' ? requirement.id : null, met: isMet, unmet: isUnmet, unverified },
    limitations,
  };
}

/* ------------------------------------------------------------------ storage */

/**
 * A file name for a session or a slot. Two ids never share one: when the id had to be changed to
 * be a file name (`a@b` and `a_b`, a long id, `C:\\x`), a digest of the id is added (review finding N1).
 */
const safe = (s, fallback) => {
  const id = String(s ?? '');
  const name = id.replace(/[^A-Za-z0-9._-]/g, '_').replace(/^\.+/, '_').slice(0, 80);
  if (!name) return fallback;
  return name === id ? name : `${name.slice(0, 60)}-${createHash('sha256').update(id).digest('hex').slice(0, 16)}`;
};

export const receiptsDir = (root, session) => path.join(paths(root).scratch, 'receipts', safe(session, 'unknown-session'));
/** `slot` is "main" for the session itself, or the subagent id. */
export const receiptFile = (root, session, slot = 'main') => path.join(receiptsDir(root, session), `${safe(slot, 'main')}.json`);

const isLink = (p) => { try { return fs.lstatSync(p).isSymbolicLink(); } catch { return false; } };

/**
 * Store a receipt. The store is inside the project and an agent can write there, so the write
 * refuses a link in place of the file or of its directory (it would be written through), keeps
 * the file private to the user, and clears the relay marker whatever was put in its place.
 * @throws when the receipt cannot be stored where it belongs
 */
export function writeReceipt(root, receipt, { session, slot = 'main' } = {}) {
  const file = receiptFile(root, session, slot);
  const dir = path.dirname(file);
  for (const p of [paths(root).scratch, path.dirname(dir), dir]) if (isLink(p)) throw new Error(`the receipt store is a link: ${path.basename(p)}`);
  fs.mkdirSync(dir, { recursive: true });
  if (isLink(file)) throw new Error('the receipt file is a link');
  fs.writeFileSync(file, `${JSON.stringify(receipt, null, 2)}\n`, { mode: 0o600 });
  try { fs.chmodSync(file, 0o600); } catch { /* a file system without modes */ }
  // A new verdict for the slot has not been relayed yet (hooks/receipt-relay.mjs).
  fs.rmSync(`${file}.relayed`, { recursive: true, force: true });
  return file;
}

/** The receipt of one slot, read by its own file name (a directory that cannot be listed is no obstacle); null when there is none. */
export function readReceipt(root, session, slot = 'main') {
  const file = receiptFile(root, session, slot);
  if (isLink(file)) return null;
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
}

export function readReceipts(root, session) {
  const dir = receiptsDir(root, session);
  let names;
  try { names = fs.readdirSync(dir); } catch { return []; }
  const out = [];
  for (const name of names.filter((n) => n.endsWith('.json')).sort()) {
    try { out.push({ file: path.join(dir, name), slot: name.slice(0, -5), receipt: JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8')) }); } catch { /* unreadable: not a receipt */ }
  }
  return out;
}
