/**
 * `emberdoor delivery evidence [--commit <id>] [--remote <name>]`: publish the receipt of one commit (REQ-DELIV-035).
 *
 * A developer runs it, or the session does, with the branch that holds the commit. It finds the newest receipt of that
 * commit that this machine holds, and adds the reduced copy to the record. A receipt that would open nothing is not
 * published: it would only take the place of a good one, and a file of the record is never changed.
 *
 * Exit: 0 it is in the record, also when it was there before; 1 there is no receipt that counts; 2 the record could not be read or written.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createGit } from './git.mjs';
import { loadPlatforms } from './data.mjs';
import { RECORD_BRANCH, openRecord } from './record-git.mjs';
import { evidenceFileOf, reduce, whyNot } from './receipt-evidence.mjs';
import { repositoryOf } from './repository.mjs';
import { stateFiles } from './state-folders.mjs';
import { readTenant } from './tenant.mjs';
import { clean, utcSeconds } from './text.mjs';
import { fileOfFormat, newerSentence } from './record-format.mjs';
import { readLedger } from './ledger.mjs';

const PUSHES = 5;
const COMMIT = /^[a-f0-9]{40,64}$/;
const REPORT = { command: 'evidence', format: 1, verdict: 'could-not-measure', exitCode: 2, commit: null, receipt: null, refused: [], reason: null };

/** Every receipt of this project that this machine holds and that is one, the newest first. */
function receiptsHere(root, kernel) {
  const folders = stateFiles(root, 'scratch', 'receipts').flatMap((dir) => {
    try { return fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => path.join(dir, e.name)); } catch { return []; }
  });
  const files = folders.flatMap((dir) => fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => path.join(dir, f)));
  const { schema, dir } = kernel.loadSchema('receipt.v1');
  return files.map((file) => { try { return JSON.parse(kernel.readInside(root, file)); } catch { return null; } })
    .filter((r) => r && !kernel.validate(schema, r, { schemaDir: dir }).length)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

/** Add one file. When another run was faster, read again; when it is there already, there is nothing to do. */
function publish(record, entry, { tenant, kernel, now }) {
  for (let tries = 0; tries < PUSHES; tries += 1) {
    const state = record.refresh(now);
    if (state.status !== 'ok') return { exitCode: 2, reason: state.reason };
    if (state.rewritten) return { exitCode: 1, reason: 'the branch of the record was rewritten or removed: run emberdoor delivery verify-ledger' };
    const ledger = readLedger(record.files(state.tip), { tenant, kernel });
    if (ledger.newer) return { exitCode: 2, reason: newerSentence(ledger.newer) };
    if (ledger.problems.length) return { exitCode: 1, reason: 'the record has problems: run emberdoor delivery verify-ledger' };
    const there = ledger.evidence.get(entry.commit);
    if (there) return { exitCode: 0, reason: 'this commit has a receipt in the record already', entry: there };
    const pushed = record.push(record.commit(state.tip, [evidenceFileOf(entry), ...(ledger.formatWritten ? [] : [fileOfFormat()])]));
    if (pushed === 'pushed') { record.refresh(now); return { exitCode: 0, reason: null, entry }; }
    if (pushed === 'denied') return { exitCode: 2, reason: `the remote refused the push to ${RECORD_BRANCH}` };
  }
  return { exitCode: 2, reason: `another run kept moving ${RECORD_BRANCH}, or the remote did not say whether the push arrived` };
}

export function evidence(ctx, { commit: wanted = 'HEAD', remote } = {}) {
  const { root, kernel } = ctx;
  if (wanted !== 'HEAD' && !COMMIT.test(wanted)) return { ...REPORT, reason: 'that is not the whole id of a commit' };
  const read = readTenant(root, kernel);
  if (!read.tenant) return { ...REPORT, reason: `the delivery file cannot be used: ${read.problems[0].text}` };
  const git = createGit({ root, kernel, env: ctx.env, spawn: ctx.spawn });
  const line = (args) => { const r = git(args); return r.ok ? r.out.toString('utf8').trim() : null; };
  const commit = line(['rev-parse', '--verify', '--quiet', `${wanted}^{commit}`]);
  const tree = commit && line(['rev-parse', '--verify', '--quiet', `${commit}^{tree}`]);
  if (!tree) return { ...REPORT, reason: 'this clone does not hold that commit' };

  const about = receiptsHere(root, kernel).map((receipt) => ({ receipt, why: whyNot(receipt, commit, kernel) }));
  const good = about.find((r) => !r.why)?.receipt;
  const refused = [...new Set(about.filter((r) => r.why && r.why !== 'it is about another commit').map((r) => r.why))];
  if (!good) return { ...REPORT, verdict: 'refused', exitCode: 1, commit, refused, reason: `this machine holds no receipt that counts for ${commit.slice(0, 12)}` };
  const now = utcSeconds(ctx.now?.());
  const entry = reduce(good, { tenant: read.tenant.tenant, commit, tree, publishedAt: now });
  const record = openRecord({ git, remote, repository: repositoryOf(read.tenant.forge, loadPlatforms()) });
  const done = publish(record, entry, { tenant: read.tenant.tenant, kernel, now });
  const verdict = ['published', 'refused', 'could-not-measure'][done.exitCode];
  return { ...REPORT, verdict, exitCode: done.exitCode, commit, receipt: done.entry ?? null, refused, reason: done.reason };
}

export function renderEvidence(r) {
  const kinds = r.receipt ? r.receipt.commands.map((c) => `${c.kind ?? 'command'} ${c.result}`).join(', ') : null;
  return [
    ...(r.receipt ? [`Receipt of ${r.commit.slice(0, 12)}: ${r.receipt.state}; ${kinds || 'no command'}`, 'No platform confirms a receipt: the run of your own CI on this commit has to be green as well.'] : []),
    ...r.refused.map((why) => `  not used: ${clean(why, 300)}`),
    `${{ published: 'In the record', refused: 'Not published', 'could-not-measure': 'Could not publish' }[r.verdict]}${r.reason ? `: ${clean(r.reason, 400)}` : ''} (exit ${r.exitCode})`,
  ].join('\n');
}
