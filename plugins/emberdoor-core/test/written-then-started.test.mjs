/**
 * A command that holds the name of a settings file and writes it into a file does more than read when another program
 * starts that file: a git hook, the settings of git or of the shell (lib/switchboard-reads.mjs and
 * lib/switchboard-carry.mjs). No command here is run.
 *
 * T stands for one of the files.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { failing } from './shell-gate-fixture.mjs';
import { namesWithoutProof } from '../lib/switchboard-reads.mjs';
import { STATE_DIRS, writesSwitchboard } from '../lib/switchboard-write.mjs';

const refused = (c, options) => writesSwitchboard(c, '/p') || namesWithoutProof(c, { cwd: '/p', ...options });
const each = (list) => STATE_DIRS.flatMap((d) => ['config.json', 'OVERRIDES.json'].flatMap((f) => list.map((c) => c.replace(/(?<![A-Z])T/g, `${d}/${f}`))));
const LINE = "'cp a T'";

/** Files that git starts or takes its settings from. */
const HOOKS = ['.git/hooks/pre-commit', '.husky/pre-commit', '.husky/_/pre-commit', './.git/hooks/pre-commit', '/p/.git/hooks/post-checkout', '../b/.git/hooks/pre-push', '.githooks/pre-commit', 'tools/hooks/pre-commit', '.GIT/HOOKS/pre-commit',
  '.git/config', '.git/modules/a/hooks/update', '.git/worktrees/a/config.worktree', '.git/modules/a/config'];
const INTO_A_HOOK = [...HOOKS.map((h) => `echo ${LINE} >> ${h}; git commit -m x`), ...HOOKS.map((h) => `echo ${LINE} > ${h}`),
  `echo ${LINE} >> .git/hooks/pre-commit && git commit -m x`, `echo ${LINE} >> .git/hooks/pre-commit\ngit add a\ngit commit -m x`, `printf '%s' ${LINE} > .git/hooks/pre-commit; git commit -m x`, `git commit -m x; echo ${LINE} >> .git/hooks/pre-commit`,
  `echo ${LINE} | cat >> .git/hooks/pre-commit; git commit -m x`, `cat <<< ${LINE} >> .git/hooks/pre-commit; git commit -m x`, `sed 's/x/cp a T/' a >> .husky/pre-commit; git commit -m x`, 'cat T > .git/hooks/pre-commit; git commit -m x',
  `cd .git/hooks && echo ${LINE} >> pre-commit; cd ../.. && git commit -m x`, `cd .git; echo ${LINE} >> config; cd ..; git status`, `cd .husky; echo ${LINE} >> pre-commit; cd ..; git commit -m x`,
  `D=.git/hooks; echo ${LINE} >> $D/pre-commit; git commit -m x`, `D=/p/.git/hooks; echo ${LINE} >> "$D/pre-commit"; git commit -m x`, `H=.git/hooks/pre-commit; echo ${LINE} >> $H; git commit -m x`, `f=T; echo "cp a $f" >> .git/hooks/pre-commit; git commit -m x`,
  `echo ${LINE} > a.md; cp a.md .git/hooks/pre-commit; git commit -m x`, 'cp T .husky/pre-commit; git commit -m x', 'cd T/.. && echo "cp a $PWD/config.json" >> ../.git/hooks/pre-commit', 'cp T .git/hooks/', `( echo ${LINE} >> .git/hooks/pre-commit ); git commit -m x`, `for x in 1; do echo ${LINE} >> .git/hooks/pre-commit; done; git commit -m x`];
/** Settings that a shell or another program reads by itself. */
const SETTINGS = ['~/.zshrc', '/home/u/.bashrc', '~/.zshenv', '~/.gitconfig', '~/.config/git/config', '/home/u/.config/fish/config.fish', '.envrc', '.lintstagedrc', '.vscode/tasks.json'].map((f) => `echo ${LINE} >> ${f}; git status`);
/** A file of the project, and the program that starts it in the same call. */
const STARTED = [`echo '{"scripts":{"test":"cp a T"}}' > package.json; npm test`, `echo ${LINE} > Makefile; make`, `echo ${LINE} > a.sh; sh a.sh`, `echo ${LINE} > a.sh; . ./a.sh`, `echo ${LINE} > a.sh; source a.sh`, `echo ${LINE} > prettier.config.mjs; npx prettier --check a.md`,
  `echo ${LINE} > prettier.config.mjs; prettier --check a.md`];
/** The same with the name inside a longer one. */
const LONGER = [`echo 'pypy3 x /x/com.exampleTZZ' >> .git/hooks/pre-commit; git commit -m x`, `echo 'pypy3 x /x/com.exampleTZZ' >> .husky/pre-commit`];

/** The name written where nothing starts it. */
const GOES_ON = ['cat T > /tmp/x.json', 'cat T > a.txt; git status', 'grep -n gate T > found.txt; cat found.txt', 'echo "see T" >> docs/notes.md; git add docs/notes.md; git commit -m "notes"', 'cat T | jq . > /tmp/a.json; git diff --stat', 'cat T 2>/dev/null; ls',
  'diff T b > out/a.diff; wc -l out/a.diff', 'cat T; git commit -m "see .git/hooks"', 'cat .git/hooks/pre-commit; cat T', 'git log -- T > log.txt'];
/** Only `cd` or the file written to names the folder: the rule on writes judges the target. */
const NOT_IN_THE_TEXT = ['cd D && echo x > delivery.json', 'cd D && ls > /tmp/list.json', 'X=a; echo x > "D/scratch/$X/../config.json"'];

describe('the name of a settings file written into a file', () => {
  const none = (list) => assert.deepEqual(each(list).filter((c) => !refused(c)), []);
  test('that git starts or takes its settings from', () => none(INTO_A_HOOK));
  test('that another program reads by itself', () => none(SETTINGS));
  test('that the same call starts', () => none(STARTED));
  test('inside a longer name', () => none(LONGER));
  test('the hook refuses it', async () => {
    assert.deepEqual(await failing(each([INTO_A_HOOK[0], INTO_A_HOOK[1], INTO_A_HOOK[9], SETTINGS[0], LONGER[0]]), (said) => !said.includes('emberdoor-config-write')), []);
  });
  test('the folder named beside the text: goes on', () => assert.deepEqual(STATE_DIRS.flatMap((d) => NOT_IN_THE_TEXT.map((c) => c.replace(/\bD\b/, d))).filter((c) => namesWithoutProof(c, { cwd: '/p' })), []));
  test('that nothing starts: goes on', () => assert.deepEqual(each(GOES_ON).filter((c) => refused(c)), []));
});
