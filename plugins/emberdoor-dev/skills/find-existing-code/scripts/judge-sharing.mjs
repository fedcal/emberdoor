#!/usr/bin/env node
// Emberdoor: share a piece of code, leave the copies apart, or put a shared piece back into its callers?
// Apache-2.0. Node >= 22, standard library only. Reads files and the git history, changes nothing.
//
// Usage: node judge-sharing.mjs case.json [--root .]
//
// case.json: { "name": "netPrice", "copies": ["src/cart.js:12", "src/invoice.js:40"], "sameReason": true,
//   "because": "both follow the tax rule", "oneDecision": true, "flags": [], "deployables": 1, "repositories": 1 }
// `newCode: true` when one of the copies is about to be written: the second use is then enough, because not writing a copy
// costs less than joining two later.
// `flags` are the switches of a piece that is shared already: [{ "name": "forInvoice", "callers": ["invoice"] }].
// `sameReason` is a person's reading. With a git history the script adds how often the copies changed together, which
// supports the reading or speaks against it, and never replaces it.
//
// Exit codes: 0 an answer, 1 something has to be said first, 2 the file could not be read.

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { runGitWhole } from '../../../lib/safe-git.mjs';
import { startedDirectly } from '../../../lib/entry.mjs';
import { exitWith, parseOptions, rootProblem } from './sources.mjs';

const PLACES = 3;
/** Words that say no idea of the domain was found. */
const VAGUE = new Set('handle handler process processor do run execute manage manager data item items thing things stuff util utils utility utilities helper helpers common shared misc generic base my the get set make service wrapper object value values info logic code function'.split(' '));
const nameParts = (name) => name.replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2').toLowerCase().match(/\p{L}+/gu) ?? [];
export const isDomainName = (name) => nameParts(String(name ?? '')).some((w) => !VAGUE.has(w));
const text = (v) => typeof v === 'string' && v.trim().length > 0;

const STEPS = {
  folder: 'the shared folder: no version, a named owner, every caller changed in the same change',
  'internal package': 'an internal package in this repository: a named owner, a line in its changelog for what callers notice, the old form removed in the same release',
  'published package': 'a published package: semantic versions, a team with time for it, a changelog that says how to move over, and an announced time in which the old form stays',
};
export const stepFor = ({ deployables = 1, repositories = 1 }) => (repositories > 1 ? 'published package' : deployables > 1 ? 'internal package' : 'folder');

/** `{ answer: 'extract' | 'leave' | 'put back' | 'ask', reasons, changes }`. */
export function judgeSharing(c) {
  const single = (Array.isArray(c.flags) ? c.flags : []).filter((f) => new Set(f?.callers ?? []).size === 1);
  if (single.length) return { answer: 'put back', reasons: single.map((f) => `"${f.name}" chooses the behaviour of one caller, ${f.callers[0]}`), changes: 'Copy it into each caller, remove what that caller does not use, then look for what is really common.' };
  const copies = [...new Set((Array.isArray(c.copies) ? c.copies : []).filter(text))];
  const missing = [];
  if (copies.length < 2) missing.push('Where are the copies? At least two places, as path:line.');
  if (typeof c.sameReason !== 'boolean') missing.push('Do the copies change for the same reason? Name the last change that was made in both, or in only one.');
  else if (!text(c.because)) missing.push('Why do you say so? One sentence in "because".');
  if (missing.length) return { answer: 'ask', reasons: missing, changes: null };
  if (!c.sameReason) return { answer: 'leave', reasons: [`they look alike and change for different reasons: ${c.because}`], changes: 'The first time the same change has to be made in both.' };
  if (copies.length < PLACES && c.oneDecision !== true && c.newCode !== true) return { answer: 'leave', reasons: [`${copies.length} places, and it is not one decision that must never differ`], changes: 'A third place that uses it, or a rule that says that they must agree.' };
  if (!isDomainName(c.name)) return { answer: 'leave', reasons: [`"${c.name ?? ''}" says no idea of the domain, so nobody will know what belongs in it`], changes: 'A name in the words of the people who use the product.' };
  const step = stepFor(c);
  return { answer: 'extract', reasons: [c.because, c.oneDecision ? 'it is one decision that must never differ' : copies.length < PLACES ? 'new code would be the second copy' : `${copies.length} places use it`, `it has a name: ${c.name}`], changes: null, step: `Next step: ${STEPS[step]}.` };
}

/** How often two or more of the files changed in one commit, or null with no history. */
export function changedTogether(root, copies) {
  const files = [...new Set(copies.map((p) => p.replace(/:\d+$/, '')))];
  if (files.length < 2) return null;
  const count = new Map();
  for (const f of files) {
    let log;
    try { log = runGitWhole(root, ['log', '--format=%H', '--', f], { timeoutMs: 20_000 }).output.toString('utf8'); } catch { return null; }
    for (const h of log.split('\n').filter(Boolean)) count.set(h, (count.get(h) ?? 0) + 1);
  }
  return count.size ? { together: [...count.values()].filter((n) => n > 1).length, commits: count.size } : null;
}

export function main(argv, out = console.log, err = console.error) {
  let c; let o;
  try {
    o = parseOptions(argv, { values: { root: '' } });
    if (o.rest.length !== 1) throw new Error('usage: judge-sharing.mjs case.json [--root .]');
    if (o.root && rootProblem(o.root)) throw new Error(rootProblem(o.root));
    c = JSON.parse(readFileSync(o.rest[0], 'utf8'));
    if (c === null || typeof c !== 'object' || Array.isArray(c)) throw new Error(`${o.rest[0]} holds no case`);
    if (o.root) for (const p of c.copies ?? []) if (!existsSync(path.join(o.root, String(p).replace(/:\d+$/, '')))) throw new Error(`${p} is not there`);
  } catch (e) { err(e.message); return 2; }
  const r = judgeSharing(c);
  out({ extract: 'EXTRACT', leave: 'LEAVE APART', 'put back': 'PUT BACK INTO THE CALLERS', ask: 'NOT YET: say first' }[r.answer]);
  for (const x of r.reasons) out(`  ${x}`);
  if (r.step) out(r.step);
  if (r.changes) out(`${r.answer === 'leave' ? 'What would change the answer' : 'How'}: ${r.changes}`);
  if (o.root && r.answer !== 'ask') {
    const h = changedTogether(o.root, c.copies ?? []);
    out(h ? `History: ${h.together} of ${h.commits} commits changed more than one of these files.${c.sameReason && !h.together ? ' None did: look again at "the same reason".' : ''}` : 'History: not measured, no commits for these files.');
  }
  return r.answer === 'ask' ? 1 : 0;
}

if (startedDirectly(import.meta.url)) exitWith(main);
