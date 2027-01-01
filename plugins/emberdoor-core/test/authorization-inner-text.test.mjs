/**
 * A text inside a command that a shell runs (M34): it is read as the command itself is, with its comments, its heredocs and its
 * joined lines. And what the gate does when it cannot finish. Nothing is ever started.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { startBudget, stopBudget, stepsUsed } from '../lib/judge-budget.mjs';
import { wholeNames } from '../lib/test-authorization/command-runs.mjs';
import { gateTools as kernel } from '../lib/test-authorization.mjs';
import { loadPrograms, programProblems, readFile } from '../lib/test-authorization/programs.mjs';
import { authorizedProject, gate, ledger, runsIn } from './authorization-fixture.mjs';

const programs = loadPrograms();
const runs = (command, opts = {}) => runsIn(command, opts, programs, kernel);
const RUN = 'nmap 192.0.2.5';
const quoted = (text) => `'${text.replaceAll("'", "'\\''")}'`;
/** Each way to give a text to a shell. */
const WAYS = {
  'bash -c': (t) => `bash -c ${quoted(t)}`, 'ssh, a text': (t) => `ssh lab ${quoted(t)}`, 'su -c': (t) => `su - kali -c ${quoted(t)}`, eval: (t) => `eval ${quoted(t)}`, 'docker run': (t) => `docker run --rm kali bash -c ${quoted(t)}`, 'wsl': (t) => `wsl -d kali bash -c ${quoted(t)}`,
  'bash, a heredoc': (t) => `bash <<'END'\n${t}\nEND`, 'bash, an open heredoc': (t) => `bash <<END\n${t}\nEND`, 'ssh, a heredoc': (t) => `ssh lab <<'END'\n${t}\nEND`, 'docker run -i': (t) => `docker run -i kali bash <<'END'\n${t}\nEND`, 'a pipe': (t) => `cat <<'END' | bash\n${t}\nEND`, 'two shells': (t) => `bash -c ${quoted(`sh -c ${quoted(t)}`)}`,
};
const inEachWay = (texts) => Object.entries(WAYS).flatMap(([name, way]) => texts.map((t) => [`${name}: ${t}`, runs(way(t)).map((r) => [r.program, r.targets, r.problem])]));

test('a run is found behind a comment or a heredoc with an apostrophe in it, and its target is read', () => {
  for (const [name, found] of inEachWay([
    `# it's the weekly look\n${RUN}`, `# the "weekly look\n${RUN}`, `ls # isn't this done?\n${RUN}`, `${RUN} # it's ours`, `cat > notes.md <<'NOTE'\nit's the first look\nNOTE\n${RUN}`,
    `# a path ends with \\\n${RUN}`, `echo a\\\\\n${RUN}`, `ls \\\n# it's here\n${RUN}`, `# it's the weekly look\n${RUN} <<NOTE`, `(cd out && ${RUN})`, `f() { ${RUN}; }; f`,
  ])) assert.deepEqual(found, [['nmap', ['192.0.2.5'], null]], name);
  assert.equal(runs(`cat <<END\n$(ls # it's here\n${RUN})\nEND`).length, 1);
  assert.equal(runs(`pwsh -c ${quoted(`# it's the weekly look\n${RUN}`)}`).length, 1);
  // For cmd the sign opens no comment.
  assert.equal(runs(`cmd /c "echo # & ${RUN}"`).length, 1);
});

test('a comment and the text of a heredoc start nothing, wherever they stand', () => {
  for (const [name, found] of inEachWay([`ls # ${RUN}`, `# first; ${RUN}\nls`, `cat > notes.md <<'NOTE'\n${RUN}\nNOTE`, 'case x in nmap) echo scan;; esac', '(cd src && pytest -k nmap -x)'])) assert.deepEqual(found, [], name);
});

test('with a permission, a script with comments runs and leaves its line', () => {
  const root = authorizedProject();
  assert.equal(gate(root, `ssh lab <<'END'\n# it's the weekly look\n${RUN} # only this one\nEND`).denied, false);
  assert.deepEqual(ledger(root).map((r) => [r.program, r.target]), [['nmap', '192.0.2.5']]);
  assert.equal(gate(root, `ssh lab <<'END'\n# it's the weekly look\nnmap 198.51.100.7\nEND`).denied, true);
});

test('a word is the one the shell receives: an escaped letter or blank, and a list in braces', () => {
  for (const command of [String.raw`su\do ${RUN}`, String.raw`do\cker run kali ${RUN}`, String.raw`eval nmap\ 192.0.2.5`, String.raw`bash -c nmap\ 192.0.2.5`, String.raw`ssh lab nmap\ 192.0.2.5`, String.raw`watch nmap\ 192.0.2.5`, String.raw`echo nmap\ 192.0.2.5 | sh`, '{sudo,nmap,192.0.2.5}', '{nmap,192.0.2.5}']) {
    assert.ok(runs(command.replace('${RUN}', RUN)).length, command);
  }
  for (const command of [String.raw`p\ython3 sqlmap.py -u http://192.0.2.5/`, '{python3,sqlmap.py,-u,http://192.0.2.5/}']) assert.deepEqual(runs(command).map((r) => r.program), ['sqlmap'], command);
  for (const command of [String.raw`ls my\ nmap`, 'cp src/{nmap,hydra}.md docs/', 'echo {nmap,a}', '{ ls src/nmap; }', String.raw`grep a\ nmap notes.md`]) assert.deepEqual(runs(command), [], command);
});

test('a shell that only checks a script runs nothing', () => {
  for (const command of ['bash -n nmap.sh', `bash -n -c '${RUN}'`, `sh -n <<'E'\n${RUN}\nE`, `zsh -fn -c '${RUN}'`]) assert.deepEqual(runs(command), [], command);
  for (const command of [`bash -c '${RUN}' -n`, `bash -in -c '${RUN}'`, `bash -n +n -c '${RUN}'`, `nu -n -c '${RUN}'`, `bash -x -c '${RUN}'`]) assert.ok(runs(command).length, command);
});

test('a program that only renews its own files needs no permission, unless it is given a system', () => {
  for (const command of ['nuclei -update-templates', 'nuclei -ut', 'nuclei --update']) assert.deepEqual(runs(command), [], command);
  for (const command of ['nuclei -ut -u http://192.0.2.5/', 'cat hosts.txt | nuclei -ut', 'nuclei -ut < hosts.txt', 'nuclei']) assert.ok(runs(command).length, command);
  const doc = readFile();
  doc.categories.exploitation.programs.find((p) => p.names.includes('nuclei')).itself = ['update'];
  assert.match(programProblems(doc)[0], /"update" is not an option/);
});

test('a name written with codes is seen where another part of the command cannot be read', () => {
  assert.ok(runs(String.raw`bash -c "$(cat next.sh)" _ $'\x6e\x6d\x61\x70'`).length);
  // An ordinary word counts only in the text that could not be read itself.
  assert.ok(runs(String.raw`bash -c "$NEXT $'\x6a\x6f\x68\x6e' hashes.txt"`).length);
  assert.deepEqual(runs(String.raw`bash -c "$NEXT a.txt"; echo $'\x6a\x6f\x68\x6e'`), []);
});

test('in PowerShell a backslash before a quote is a part of the path', () => {
  assert.equal(runs(`cd C:\\'my files'; ${RUN}`, { pwsh: true }).length, 1);
});

test('the length of a command is asked first, and the look for names has a budget', () => {
  const root = authorizedProject({ permissions: null, tests: null });
  const open = '('.repeat(3_000_000);
  startBudget(() => { throw new Error('past'); }, { maxMs: Infinity });
  try { assert.throws(() => wholeNames(`${open}\nls nmap`, programs), /past/); } finally { stopBudget(); }
  // Then the text as it stands is searched: a name in it is refused, and no name is no reason.
  const named = gate(root, `${open}\n${RUN}`);
  assert.match(named.reason, /it names nmap, of the programs of an active test, and is longer than the 64000 characters/);
  assert.equal(gate(root, `${'('.repeat(100_000)}\nls a`).denied, false);
  startBudget(() => {}, { maxMs: Infinity });
  try { assert.deepEqual(wholeNames(`${open}\nn"m"ap a`, programs, { asTyped: true }).names, ['nmap']); } finally { stopBudget(); }
  assert.ok(stepsUsed() < 12_000_000 * 2);
});
