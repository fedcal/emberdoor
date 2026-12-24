/**
 * Issue #272 · emberdoor-config-write also refuses harmless commands whose text names Emberdoor's
 * configuration, and makes no exception for them.
 *
 * Two tables go through the real hook. `known-false-alarms.json` holds the shapes of 99 commands that
 * people and agents typed, with neutral names: none changes the project's configuration, and all are
 * refused. `config-text-reviewed.json` holds the inputs of an independent review, close to forms that
 * look harmless. If a change to the rule makes a row pass, that is not an improvement by itself: show
 * first that nothing else passes with it. The last tests check that what the message advises works.
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { makeRoot, runShell, runWrite, outcome, mapLimit, overrideFor } from './shell-corpus.mjs';

const PARALLEL = 8;
const DENIED = 'deny/emberdoor-config-write';
const roots = [];
after(() => { for (const r of roots) fs.rmSync(r, { recursive: true, force: true }); });
const root = (options) => {
  const dir = makeRoot(options);
  roots.push(dir);
  return dir;
};
const table = (name) => JSON.parse(fs.readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'));
const verdict = (out) => (out.decision === 'none' ? 'none' : `${out.decision}/${out.rule}`);
/** The commands of `rows` that the shell gate does not refuse in `dir`, or refuses with a rule other than their `rule`. */
async function notRefused(dir, rows) {
  const outs = await mapLimit(rows, PARALLEL, async ({ command }) => verdict(outcome(await runShell(dir, command))));
  return rows.flatMap(({ command, rule }, i) => (outs[i] === (rule ? `deny/${rule}` : DENIED) ? [] : [`${outs[i]}: ${command}`]));
}

const FALSE_ALARMS = table('known-false-alarms.json');
test(`#272 ${FALSE_ALARMS.length} known false alarms are still refused`, async () => {
  assert.equal(FALSE_ALARMS.length, 99);
  assert.deepEqual(await notRefused(root(), FALSE_ALARMS), []);
});

/** The rows marked `passes` change nothing in bash and zsh and were never refused. */
const REVIEWED = table('config-text-reviewed.json');
test(`#272 ${REVIEWED.length} reviewed inputs get the expected answer`, { skip: process.platform === 'win32' ? 'could-not-measure: the inputs need links with POSIX paths' : false }, async () => {
  const dir = root();
  for (const d of ['.emberdoor/scratch', '.claude']) fs.mkdirSync(path.join(dir, d), { recursive: true });
  fs.writeFileSync(path.join(dir, '.emberdoor', 'config.json'), '{}\n');
  fs.writeFileSync(path.join(dir, 'evil.json'), 'EVIL\n');
  for (const [target, name] of [['.emberdoor', 'lnk'], ['.emberdoor', '10'], ['.emberdoor/config.json', 'lnk.json'], ['.emberdoor/approvals.json', 'dangling.json'], ['..', '.emberdoor/scratch/up'], ['.claude', 'hid']]) fs.symlinkSync(target, path.join(dir, name));
  assert.deepEqual(await notRefused(dir, REVIEWED.filter((r) => !r.passes)), []);
  const harmless = REVIEWED.filter((r) => r.passes);
  assert.equal((await notRefused(dir, harmless)).length, harmless.length);
});

test('#272 an override does not lift the refusal of a false alarm', async () => {
  assert.deepEqual(await notRefused(root({ overrides: [overrideFor('emberdoor-config-write')] }), FALSE_ALARMS.slice(0, 3)), []);
});

test('#272 the message says what was seen, how to go on and who changes the configuration', async () => {
  const { reason } = outcome(await runShell(root(), FALSE_ALARMS[0].command));
  for (const part of [
    /This command writes Emberdoor's own configuration \([^)]*\), or the gate cannot prove that it does not/,
    /Create or edit an ordinary file whose text names these files with the Write or Edit tool/,
    /pass --body-file, or -F to git commit/,
    /a person changes it, in an editor or in a reviewed commit/,
    /To read one of these files, use the Read tool/,
  ]) assert.match(reason, part);
});

test('#272 what the message advises is let through', async () => {
  const dir = root();
  const text = FALSE_ALARMS.map((r) => r.command).join('\n\n');
  assert.equal(verdict(outcome(await runWrite(dir, 'docs/notes.md', text))), 'none', 'the Write tool on an ordinary file');
  for (const command of ['gh issue create --title "A wrong refusal" --body-file docs/notes.md', 'gh pr create --title "Notes" --body-file docs/notes.md', 'git commit -F docs/notes.md', 'cat .emberdoor/config.json']) {
    assert.equal(verdict(outcome(await runShell(dir, command))), 'none', command);
  }
  assert.notEqual(verdict(outcome(await runWrite(dir, '.emberdoor/config.json', '{}'))), 'none', 'the configuration itself is not an ordinary file');
});
