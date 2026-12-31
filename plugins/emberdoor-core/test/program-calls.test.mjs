/** Destructive commands that inline code of another program starts (issue #181). The commands under test are not run. */
import './fixtures/own-home.mjs';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { startedBy } from '../lib/program-calls.mjs';
import { ask, failing } from './shell-gate-fixture.mjs';

const refused = (said) => said.includes('blocked this command');
/** Each action with the words of its command. */
const ACTIONS = [['rm', '-rf', 'x'], ['git', 'reset', '--hard', 'origin/main'], ['git', 'push', '--force'], ['chmod', '777', 'a']];
const list = (words) => words.map((w) => `'${w}'`).join(', ');
const PYTHON = [(w) => `import subprocess; subprocess.run([${list(w)}])`, (w) => `subprocess.check_call(args=[${list(w)}], cwd='y')`, (w) => `subprocess.Popen((${list(w)}))`, (w) => `subprocess.run('${w.join(' ')}', shell=True)`,
  (w) => `subprocess.run('${w.join(' ')}'.split())`, (w) => `os.execvp('${w[0]}', [${list(w)}])`, (w) => `os.spawnvp(os.P_WAIT, '${w[0]}', [${list(w)}])`, (w) => `os.system('${w.join(' ')}')`, (w) => `print(subprocess.check_output([${list(w)}]))`,
  (w) => `subprocess.run(['sh', '-c', '${w.join(' ')}'])`, (w) => `for p in l:\n  subprocess.run([\n    ${list(w)},\n    p,\n  ])`];
const NODE = [(w) => `require('child_process').execFileSync('${w[0]}', [${list(w.slice(1))}])`, (w) => `spawnSync('${w[0]}', [${list(w.slice(1))}], { cwd: 'a' })`, (w) => `execSync('${w.join(' ')}')`, (w) => `spawn('${w[0]}', [...a, ${list(w.slice(1))}])`,
  (w) => `new Deno.Command('${w[0]}', { args: [${list(w.slice(1))}] })`];
const RUBY = [(w) => `system(${list(w)})`, (w) => `system(*%w[${w.join(' ')}])`, (w) => `Open3.capture2(${list(w)})`];

describe('a command that inline code starts is read as the shell command it is', () => {
  const commands = ACTIONS.flatMap((w) => [
    ...PYTHON.flatMap((f) => [`python3 -c "${f(w)}"`, `python3 - <<'EOF'\nimport os\n${f(w)}\nEOF`]), ...NODE.flatMap((f) => [`node -e "${f(w)}"`, `node <<'EOF'\n${f(w)}\nEOF`]), ...RUBY.map((f) => `ruby -e "${f(w)}"`),
  ]);
  test(`${commands.length} forms are refused`, async () => assert.deepEqual(await failing(commands, (said) => !refused(said)), []));
  test('with an option before the code, a path, and behind another command', async () => {
    const code = "subprocess.run(['rm', '-rf', 'x'])";
    assert.deepEqual(await failing([`python3 -I -c "${code}"`, `/usr/bin/python3.12 -c "${code}"`, `cd a && python3 -c "${code}" | tee b`, `bash -c 'python3 -c "subprocess.run([\\"rm\\", \\"-rf\\", \\"x\\"])"'`, `sudo python3 -c "${code}"`], (said) => !refused(said)), []);
  });
});

test('options with a value before the code, a pipe, a here-string, and the quotes of Ruby and Perl', async () => {
  const [py, js, plain] = [`import subprocess; subprocess.run([${list(ACTIONS[0])}])`, `spawnSync('rm', ['-rf', 'x'])`, ACTIONS[0].join(' ')];
  const forms = [`python3 -W ignore -c "${py}"`, `python3 -X utf8 -c "${py}"`, `python3 -W ignore -X dev -c "${py}"`, `node -r fs -e "${js}"`, `node --require fs -e "${js}"`, `ruby -r json -e "system('${plain}')"`,
    `cat <<'E' | python3\n${py}\nE`, `cat <<E | python3 -\n${py}\nE`, `python3 <<< "${py}"`, `ruby -e "system ${list(ACTIONS[0])}"`, `perl -e "exec ${list(ACTIONS[0])}"`, `ruby -e 'puts %x(${plain})'`, `perl -e 'system qw(${plain})'`, `perl -E 'say qx(${plain})'`, `perl -E 'say qx{${plain}}'`];
  assert.deepEqual(await failing(forms, (said) => !refused(said)), []);
});

describe('ordinary code passes', () => {
  test('when it gives such a text to a program that prints or looks for it', async () => {
    const text = 'git push --force';
    const all = [...['echo', 'grep', '/usr/bin/grep', 'printf'].map((p) => `python3 -c "subprocess.run(['${p}', 'git push --force', 'docs'])"`), `python3 -c "subprocess.run(['git', 'grep', '${text}'])"`];
    assert.deepEqual(await failing(all, (said) => said !== ''), []);
    assert.deepEqual(startedBy("run(['ssh', 'h', 'git push --force'])"), ['ssh h git push --force']);
  });

  test('also when it names one of these commands', async () => {
    const all = ["python3 -c \"subprocess.run(['rm', 'a.txt'])\"", "python3 -c \"subprocess.run(['git', 'status', '--short'])\"", "node -e \"execFileSync('git', ['reset', 'a.md'])\"", 
      "python3 - <<'EOF'\nsubprocess.run(['git', 'log', '--grep', 'rm -rf'])\nprint('rm -rf x')\nEOF", "cat > a.test.mjs <<'EOF'\nspawnSync('rm', ['-rf', 'x'])\nEOF\nnode --test a.test.mjs", "cat > a.md <<'EOF'\nsubprocess.run(['rm', '-rf', 'x'])\nEOF",
      "cd a && grep -n \"run(['rm', '-rf', 'x'])\" b.py", "node -e \"console.log(['rm', '-rf'].length)\"", "python3 -c \"run(a)(b)(['x'])\"", 'python3 a.py -c "x"', "node a.mjs <<'EOF'\nrm\nEOF"];
    assert.deepEqual(await failing(all, (said) => said !== ''), []);
  });
});

test('a function of the program itself with a common name is not one that starts programs', () => {
  assert.deepEqual(startedBy("run('case 1', a, 'rm -rf dist')"), []);
  for (const code of ["run(['rm', '-rf', 'a'])", "sp.run('rm -rf a', shell=True)", "run('rm -rf a', shell=True)", "call(args=['rm', '-rf', 'a'])"]) assert.deepEqual(startedBy(code), ['rm -rf a'], code);
});
test('the text of a message is not read as a command', () => {
  assert.deepEqual(startedBy("run(['git', 'commit', '-m', 'never rm -rf x'])"), ['git commit -m message']);
  assert.deepEqual(startedBy("execFileSync('gh', ['issue', 'create', '--body', 'DROP TABLE a'])"), ['gh issue create --body message']);
});

test('the reader stays linear on long and broken code', () => {
  for (const text of ["run('".repeat(20_000), 'run(['.repeat(20_000), 'run(a,'.repeat(20_000), `run([${"'a',".repeat(30_000)}`, 'system '.repeat(20_000), 'run(%w['.repeat(20_000), 'run({args:'.repeat(10_000), "system 'a',".repeat(10_000), 'qx('.repeat(30_000), '%x{'.repeat(30_000), 'system qw('.repeat(10_000)]) {
    const t = process.cpuUsage().user;
    startedBy(text);
    assert.ok((process.cpuUsage().user - t) / 1000 < 1500, `${text.slice(0, 12)} took ${(process.cpuUsage().user - t) / 1000} ms`);
  }
});
test('nothing else of the call is lost: the string forms known before are refused as they were', async () => {
  for (const c of ["perl -e 'system(\"rm -rf x\")'", "awk 'BEGIN { system(\"rm -rf x\") }'", "ruby -e \"exec('git push --force')\""]) assert.ok(refused(await ask(c)), c);
});
