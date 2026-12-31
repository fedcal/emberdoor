/**
 * What a piece of work teaches (ROADMAP M114, REQ-CONS-ORG-028). Node standard library only. It writes nothing.
 *
 *   learning(doc, { root, causes })   { candidates: [{ kind, what }], captured: { facts, runbooks } | null, unmeasured }
 *   captured(doc, root, to)           the fact and runbook files that git shows as new or changed since the acceptance
 *   taught(knowledge)                 did it leave something behind? A sentence that says so is not enough
 *
 * Each candidate comes from a record. Whether it is worth keeping is for `memory-curator`, `runbook-author` and a person.
 */

import path from 'node:path';

import { listCandidates } from './corrections.mjs';
import { listRunbooks, paths } from './emberdoor.mjs';
import { workedOn } from './engagement.mjs';
import { wavesOf } from './engagement-state.mjs';
import { entry, readText, why } from './read-whole.mjs';
import { instant, isFilled, isObject } from './register-values.mjs';
import { runGit } from './safe-git.mjs';

const posix = (p) => p.split(path.sep).join('/');
const TWICE = 2;
/** What git gets from a record is a commit and never an option. */
const SHA = /^[0-9a-f]{7,64}$/;

export function captured(doc, root, to = 'HEAD') {
  const from = (doc.history ?? []).find((h) => h.to === 'accepted')?.commit;
  if (!from) return { unknown: 'the commit at the acceptance was not recorded, so what was captured since is not known' };
  if (![from, to].every((c) => c === 'HEAD' || SHA.test(c))) return { unknown: 'a commit in the record is not one, so what was captured since is not known' };
  const p = paths(root);
  const [facts, runbooks] = [path.join(p.memory, 'facts'), p.runbooks].map((d) => `${posix(path.relative(root, d))}/`);
  try {
    const files = String(runGit(root, ['diff-tree', '-r', '--name-only', '--diff-filter=AM', '--relative', '-z', from, to, '--', facts, runbooks])).split('\0').filter((f) => f.endsWith('.md'));
    return { facts: files.filter((f) => f.startsWith(facts)), runbooks: files.filter((f) => f.startsWith(runbooks)) };
  } catch { return { unknown: 'git cannot say what changed since the acceptance' }; }
}

export const taught = (k) => (k.captured ? k.captured.facts.length + k.captured.runbooks.length > 0 : isFilled(k.learned));

function decisions(waves) {
  return waves.flatMap((w) => w.files.flatMap((f) => f.docs.filter((d) => d.schema === 'adr.v1' && d.status === 'accepted').map((d) => ({ kind: 'decision', what: `${d.title} (${f.file})` }))));
}

function categories(waves) {
  const seen = waves.flatMap((w) => {
    const docs = w.files.flatMap((f) => f.docs);
    const all = [...docs, ...docs.flatMap((d) => (Array.isArray(d.findings) ? d.findings : []))].filter((d) => isObject(d) && isFilled(d.category) && d.verdict !== 'refuted');
    return [...new Set(all.map((d) => d.category.trim().toLowerCase()))];
  });
  return [...Map.groupBy(seen, (c) => c)].filter(([, all]) => all.length >= TWICE).map(([c, all]) => ({ kind: 'finding in several waves', what: `${c} (${all.length} waves)` }));
}

/** `git push origin main` and `git push --tags` are one action, `git push`; a connector is its tool. */
const nameOf = (r) => (String(r.tool).startsWith('mcp__') ? r.tool : String(r.action ?? '').trim().split(/\s+/).slice(0, 2).join(' '));

function repeated(root, during, unmeasured) {
  const file = path.join(paths(root).base, 'audit', 'actions.jsonl');
  let rows;
  try {
    if (!entry(file)) { unmeasured.push('no action ledger is kept, so what was done more than once is not known'); return []; }
    rows = readText(file).split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l));
  } catch (e) { unmeasured.push(`the action ledger cannot be read (${e instanceof SyntaxError ? 'a line is not JSON' : why(e)})`); return []; }
  const mine = rows.filter((r) => isObject(r) && ['outward', 'irreversible'].includes(r.class) && nameOf(r) && during(instant(r.ts)));
  const books = listRunbooks(root).map((b) => `${b.slug} ${b.title} ${b.trigger}`.toLowerCase());
  return [...Map.groupBy(mine, nameOf)].filter(([name, all]) => all.length >= TWICE && !books.some((b) => b.includes(name.toLowerCase())))
    .map(([name, all]) => ({ kind: 'repeated action', what: `${name}, ${all.length} times, and no runbook names it` }));
}

export function learning(doc, { root, causes = [], to }) {
  const unmeasured = [];
  const waves = wavesOf(root, doc.id, unmeasured);
  const times = workedOn(doc);
  const during = (t) => times.some(([from, end]) => t >= from && (end === null || t <= end));
  const got = captured(doc, root, to);
  if (got.unknown) unmeasured.push(got.unknown);
  return {
    candidates: [
      ...decisions(waves),
      ...listCandidates(root).filter((c) => during(instant(c.at))).map((c) => ({ kind: 'correction', what: c.sentence })),
      ...repeated(root, during, unmeasured), ...categories(waves),
      ...causes.map((c) => ({ kind: 'cause in several engagements', what: `${c.cause} (${c.engagements.join(', ')})` })),
    ],
    captured: got.unknown ? null : got, unmeasured,
  };
}
