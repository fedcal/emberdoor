/**
 * The gate of active tests on long commands (M34, N25). A hook that is stopped at its time limit decides nothing, so the reader's
 * work must grow with the length and no faster. Compared by processor time at two sizes, never by the clock: a busy machine changes nothing.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { startBudget, stopBudget } from '../lib/judge-budget.mjs';
import { findRuns, mayStart, wholeNames } from '../lib/test-authorization/command-runs.mjs';
import { gateTools as kernel } from '../lib/test-authorization.mjs';
import { loadPrograms } from '../lib/test-authorization/programs.mjs';
import { LONG, authorizedProject, gate, ledger, planned, runsIn } from './authorization-fixture.mjs';

const programs = loadPrograms();
const long = (unit, length) => {
  let text = '';
  for (let i = 0; text.length < length; i += 1) text += typeof unit === 'function' ? unit(i) : unit;
  return `${text}\nls src/nmap`;
};
const read = (text) => { if (mayStart(text, programs)) findRuns(text, {}, programs, kernel); };
const used = (from) => { const { user, system } = process.cpuUsage(from); return (user + system) / 1000; };
/** Milliseconds of processor time, the least of three. */
function cost(text) {
  const once = () => { const from = process.cpuUsage(); read(text); return used(from); };
  return Math.min(once(), once(), once());
}
/**
 * The same over many readings. Windows counts processor time in steps of about 16 ms, and the least of three short readings
 * is one in which no memory was collected, which a long reading cannot avoid. Here each group lasts long enough for
 * both: the milliseconds of one reading are those of the group, divided.
 */
const GROUP = 400;
function steadyCost(text) {
  const group = () => {
    const from = process.cpuUsage();
    let readings = 0;
    do { read(text); readings += 1; } while (used(from) < GROUP);
    return used(from) / readings;
  };
  return Math.min(group(), group(), group());
}
/** Four times this is the longest command the hook reads. */
const SMALL = 16_000;
/** What cannot be told from the noise of a process. */
const NOISE = 25;
/** Each of these once took time that grew with the square of the length, or could: a join, a slice or a search of the whole text in a loop. */
const UNITS = {
  'case and $( )': 'case x in x) echo $(ls a);; esac\n', 'case inside one $( )': 'x) ls a;; ', 'patterns of case': 'x) echo a;;\n', 'functions': 'f() { ls; }\n', 'arrays': 'a=(x y z)\n', 'open arithmetic': 'echo $((1 + a[0]) \n', 'many $( )': 'echo $(ls a)\n',
  'assignments': (i) => `VAR${i}=value; echo $VAR${i}\n`, 'heredocs': "cat <<'E'\nls a\nE\n", 'pipes into a shell': 'echo a | cat | sh\n', 'texts for a shell': 'sh -c "ls a"\n', 'process substitutions': 'tee >(cat)\n', 'dd': 'dd ', 'files copied': 'echo a > b; cp b c\n', 'echo options': '-n ',
  // Each pattern of the reader, against the word or the text that makes a careless one start again at every character.
  'a letter that is not there': { of: (n) => `docker run -${'i'.repeat(n)}! a` }, 'colons of an image': { of: (n) => `docker run ${':'.repeat(n)}/a nmap` }, 'at signs of an image': { of: (n) => `docker run '${'@'.repeat(n)}\na' nmap` },
  'dots of a path': { of: (n) => `nmap http://192.0.2.5/${'.'.repeat(n)}a` }, 'slashes of a path': { of: (n) => `nikto -h http://192.0.2.5${'/a'.repeat(n / 4)}${'/'.repeat(n / 2)}a` }, 'an address of another kind': { of: (n) => `nmap 'ftp://a${':'.repeat(n)}\n'` },
  'options of a shell': { of: (n) => `sh -${'c'.repeat(n)}` }, 'options of a language': { of: (n) => `python3 -${'c'.repeat(n)}` }, 'options of script': { of: (n) => `script -${'c'.repeat(n)}` },
  'line breaks in $( ) beside a case': { of: (n) => `case x in x) echo $(${'\n'.repeat(n)}ls);; esac` }, 'blanks in $( ) beside a case': { of: (n) => `case x in x) echo $(ls;${' '.repeat(n)}ls);; esac` },
  'a pattern of many in': { of: (n) => `case x in ${'in '.repeat(n / 3)}) ls;; esac` }, 'a pattern of many in, no sign before it': { of: (n) => `${'in '.repeat(n / 3)}) ls` }, 'one line, then closed brackets': { of: (n) => `echo ${'a'.repeat(n / 2)}${')'.repeat(n / 2)}` },
  'a long literal, then functions': { of: (n) => `echo $'${'a'.repeat(n / 2)}' ${'f()'.repeat(n / 6)}` }, 'pipes to a quoted path': { of: (n) => `awk '${'|"////////'.repeat(n / 10)}'` }, 'open(': { of: (n) => `perl -e '${'open('.repeat(n / 5)}'` },
  'code': `python3 -c 'print(1)'\n`, 'one long word': 'aproxy', 'xargs': 'ls | xargs -n1 echo a\n', 'find': 'find . -exec ls {} \\; ', 'quotes': `echo "it's" 'a b'\n`,
};

test('four times the text takes less than six times the work', () => {
  const slow = [];
  for (const [name, unit] of Object.entries(UNITS)) {
    const wrap = name === 'case inside one $( )' ? (n) => `echo $(case x in ${long(unit, n).replace('\nls src/nmap', '')} esac)\nls src/nmap` : (n) => unit.of ? `${unit.of(n)}\nls src/nmap` : long(unit, n);
    // A second, longer look before a verdict: the first runs also pay for the compiler.
    const ratio = (of) => { const [large, small] = [of(wrap(4 * SMALL)), of(wrap(SMALL))]; return { times: large / Math.max(small, NOISE), large, small }; };
    let seen = ratio(cost);
    if (seen.times >= 6) seen = ratio(steadyCost);
    if (seen.times >= 6) slow.push(`${name}: ${seen.times.toFixed(1)} (${seen.small.toFixed(0)} ms, then ${seen.large.toFixed(0)} ms)`);
  }
  assert.deepEqual(slow, []);
});

test('a pattern that opens itself again and again ends at the budget, and not at the bottom of the stack', () => {
  for (const unit of ['sudo ', 'sudo -a sudo ', 'find -exec ', 'ssh a ', 'function f ', '$(', 'nmap a ', '{ sh; ']) {
    let past = null;
    startBudget((p) => { past = p; }, { maxMs: Infinity });
    try { findRuns(long(unit, 64_000), {}, programs, kernel); } catch (e) { assert.ok(past, `${unit}: ${e.name} ${e.message}`); } finally { stopBudget(); }
  }
});

test('the hook refuses what is too long, too much work or too many runs, and says which', () => {
  const root = authorizedProject({ tests: [planned('network-scanning')] });
  const why = (command) => { const r = gate(root, command); assert.ok(r.denied, command.slice(0, 60)); return r.reason; };
  assert.match(why(`${long('echo a\n', 64_001)}`), /longer than the 64000 characters/);
  // The way out it names is about the size, not about a permission that may be there (N28).
  assert.match(why(long('echo a\n', 64_001)), /What to do: split it into shorter commands/);
  assert.doesNotMatch(why(long('echo a\n', 64_001)), /write the permission/);
  assert.match(why(long('sudo ', 60_000)), /takes more work to read[\s\S]*split it into shorter commands/);
  assert.match(why(long((i) => `nmap 192.0.2.5 -p ${i}\n`, 2_000)), /runs of an active test, and this gate judges at most 50/);
  assert.equal(gate(root, long('echo hello world\n', 63_000)).denied, false);
  // A long command that names none of the programs is not read at all.
  assert.equal(gate(root, 'echo a\n'.repeat(60_000)).denied, false);
});

test('off, it refuses nothing: one line for each run, however many, and one for a command it did not read (N29)', () => {
  const root = authorizedProject({ config: { testAuthorizationGate: { disabled: true, reason: 'personal exercise lab, isolated network', since: '2026-12-01' } }, permissions: null, tests: null });
  const added = (command) => { const before = ledger(root).length; assert.equal(gate(root, command).denied, false, command.slice(0, 40)); return ledger(root).slice(before); };
  for (const count of [1, 50, 51, 700]) {
    const rows = added(Array.from({ length: count }, (_, i) => (i % 2 ? `nikto -h http://192.0.2.${i % 250}/` : `nmap 192.0.2.${i % 250}`)).join('\n'));
    assert.equal(rows.length, count);
    assert.ok(rows.every((r, i) => r.testAuthorizationGate === 'disabled' && r.program === (i % 2 ? 'nikto' : 'nmap') && r.target.includes(`192.0.2.${i % 250}`)));
  }
  // Equal runs are as many as they are written, whatever reads them, and one run read in two ways is one.
  const run = 'nmap 192.0.2.5';
  for (const [command, count] of [[`${run}; ${run}`, 2], [`sh <<'E'\n${run}\n${run}\nE`, 2], [`(${run}); { ${run}; }`, 2], [`echo "it's $(${run})"`, 1], [`sudo -Z kali ${run}`, 1], [`sh -c "sh -c '${run}'"`, 1]]) assert.equal(added(command).length, count, command);
  const unread = [[`${'echo a\n'.repeat(9_500)}nmap 192.0.2.5`, /^not read: too long, \d+ characters; it names nmap/], [long('sudo ', 60_000), /^not read: too much work, \d+ characters; it names nmap/], [`echo it's $'\\x6e'\n${'echo a\n'.repeat(9_500)}`, /^not read: too long, \d+ characters; it holds letters written as codes/]];
  for (const [command, says] of unread) {
    const rows = added(command);
    assert.deepEqual(rows.map((r) => [r.testAuthorizationGate, r.program, r.outcome]), [['disabled', null, 'let-through']]);
    assert.match(rows[0].action, says);
  }
  assert.deepEqual(added(`${'echo a\n'.repeat(9_500)}echo hydrate`), []);
  // An input that holds no command is not refused either.
  const before = ledger(root).length;
  assert.equal(gate(root, '', { raw: JSON.stringify({ tool_name: 'Bash', tool_input: {}, cwd: root }) }).denied, false);
  assert.match(ledger(root)[before].action, /^not read: hook input was unreadable/);
});

test('above the limit a name counts as a word of its own, and not inside another word (N30)', () => {
  const root = authorizedProject({ permissions: null, tests: null });
  const page = (words) => `cat > page.md <<'END'\n${'a line of text\n'.repeat(4_500)}${words}\nEND`;
  for (const words of ['hydrate, rehydrated, Johnson', 'johnny and unmapped']) assert.equal(gate(root, page(words)).denied, false, words);
  for (const words of ['nmap 192.0.2.5', '/usr/bin/nmap a', 'NMAP.exe a', 'nmap-7.95 a', "n''map a", 'n\\map a', 'n\\\nmap a', 'printf "x\\nnmap a"', 'p+"nmap a"', 'x=nmap', '{nmap,a}', '["sudo","nmap"]']) {
    const r = gate(root, page(words));
    assert.ok(r.denied, words);
    assert.match(r.reason, /it names nmap, of the programs of an active test, and is longer/, words);
  }
});

test('a run refused when short is refused behind a long text too, and leaves its line when the gate is off (N31)', () => {
  // Every command of the other test files is asked the same, without a process: runsIn() of authorization-fixture.mjs.
  const root = authorizedProject({ permissions: null, tests: null });
  const off = authorizedProject({ config: { testAuthorizationGate: { disabled: true, reason: 'personal exercise lab, isolated network', since: '2026-12-01' } }, permissions: null, tests: null });
  for (const command of ['python3 sqlmap.py -u http://198.51.100.7/', 'perl nikto.pl -h 198.51.100.7', 'ruby wpscan.rb --url http://198.51.100.7/', "su -c'nmap 198.51.100.7'", 'ssh lab "python3 sqlmap.py -u http://198.51.100.7/"', 'echo $(nmap 198.51.100.7)']) {
    for (const text of [command, `${LONG}${command}`]) {
      assert.ok(gate(root, text).denied, `${text.length} ${command}`);
      const before = ledger(off).length;
      assert.equal(gate(off, text).denied, false);
      assert.equal(ledger(off).length, before + 1, `${text.length} ${command}`);
    }
  }
  // The harmless commands of the list, with every listed name inside a longer word, name nothing: hydrate, Johnson.
  const { honest, pwshHonest } = JSON.parse(fs.readFileSync(new URL('./fixtures/authorization-commands.json', import.meta.url), 'utf8'));
  const known = new RegExp([...programs.keys()].sort((a, b) => b.length - a.length).map((n) => n.replace(/[.+]/g, '\\$&')).join('|'), 'gi');
  const inside = [...honest, ...pwshHonest].map((c) => c.replace(known, (n) => (n === 'hydra' ? 'hydrate' : n === 'john' ? 'Johnson' : `un${n}ed`)));
  assert.ok(inside.filter((c) => mayStart(c, programs)).length > 100);
  assert.deepEqual(inside.filter((c) => wholeNames(`${LONG}${c}`, programs).names.length), []);
  for (const words of ['npm run hydrate', 'git log --author Johnson']) assert.equal(gate(root, `${LONG}${words}`).denied, false, words);
});

test('a word is read as the program receives it, by the one reader of the kernel, for names and for the files a command writes', () => {
  // How the name is written changes nothing, behind a long text as in a short one.
  for (const word of ['n"m"ap', 'n${X:-m}ap', '${X:-nmap}', String.raw`$'\x6e\x6d\x61\x70'`, String.raw`n$'\155'ap`, String.raw`n\map`, 'n${X:-"m"}ap']) {
    assert.ok(mayStart(`${word} 192.0.2.5`, programs), word);
    assert.deepEqual(wholeNames(`${LONG}${word} 192.0.2.5`, programs).names, ['nmap'], word);
  }
  const inner = (command) => runsIn(command, {}, programs, kernel);
  // An escaped quote is a quote for the shell inside: the name and the target are read, and a permission for it holds.
  assert.deepEqual(inner(`bash -c 'n'\\''m'\\''ap '\\''192.0.2.5'\\'''`).map((r) => [r.program, r.targets]), inner('nmap 192.0.2.5').map((r) => [r.program, r.targets]));
  assert.deepEqual(inner(`bash -c 'echo '\\''nmap 192.0.2.5'\\'''`), []);
  // And the whole gate says the same, wherever the name stands and however long the command is (N36). A value that another variable may replace is not a name that is written out.
  const root = authorizedProject({ permissions: null, tests: null });
  for (const word of ['n"m"ap', 'n${X:-m}ap', '${X:-nmap}', "n$'m'ap", 'n$"m"ap', "$'nm'ap", "n$\\\n'm'ap", String.raw`$'\x6e\x6d\x61\x70'`]) {
    for (const command of [`${word} 192.0.2.5`, `echo "$(${word} 192.0.2.5)"`, `echo $(${word} 192.0.2.5)`, `echo "a \`${word} 192.0.2.5\` b"`, `sudo ${word} 192.0.2.5`, `bash -c '${word.replaceAll("'", "'\\''")} 192.0.2.5'`]) {
      for (const text of command.startsWith('echo "') ? [command, `${LONG}${command}`] : [command]) assert.equal(gate(root, text).denied, true, `${text.length} ${command}`);
    }
  }
  // A file that the command itself writes is not read by the gate, however its name is written.
  for (const file of ['run.sh', 'r"u"n.sh', String.raw`r\un.sh`, '${F:-run.sh}', String.raw`$'r\x75n.sh'`]) for (const write of [`printf 'nmap 192.0.2.5' > ${file}`, `printf 'nmap 192.0.2.5' | tee ${file}`, `printf 'nmap 192.0.2.5' > a; cp a ${file}`]) {
    assert.equal(runsIn(`${write}; sh run.sh`, {}, programs, kernel).length, 1, `${write}; sh run.sh`);
  }
  // Only letters that stay codes hide a name: a pattern that ends with "$", or a tab, does not.
  const hidden = (text) => wholeNames(`${LONG}${text}`, programs).hidden;
  for (const text of ["grep 'foo$' a.txt", String.raw`printf $'a\tb'`, "sed 's/a$/b/' a.txt"]) assert.equal(hidden(text), false, text);
  for (const text of [String.raw`python3 <<'E'` + '\n' + String.raw`it's $'\x6e'` + '\nE', String.raw`echo it's $'\x6e'`, 'powershell -enc bm1hcCAxOTIuMC4yLjU=']) assert.equal(hidden(text), true, text);
});

test('a script gets one answer, given to its interpreter or started by its own path', () => {
  const OF = { py: ['python3', 'python3 -u', 'python3 -W ignore', 'python3.12', 'pypy3', 'ipython', 'coverage run', 'coverage run -p --source a', 'python3 -m coverage run', 'python3 -m pdb', 'python3 -m pdb -c continue'], rb: ['ruby', 'ruby -w', 'ruby -I lib', 'ruby -r json', 'ruby -ropen-uri'], pl: ['perl', 'perl -w', 'perl -I lib', 'perl -I a -I b', 'perl -Iperl5/lib'], js: ['node', 'node --import a', 'node -r a/b', 'node --test', 'bun', 'bun run', 'deno run -A'], php: ['php', 'php -f'] };
  const PATHS = ['', './', '../tools/', '/opt/a/', '~/a/'];
  const BEFORE = ['', 'sudo ', 'env A=1 ', 'cd a && ', 'timeout 9 '];
  const look = (command) => runsIn(command, {}, programs, kernel);
  // Every listed program, with every ending. runsIn() asks each command behind a long text too.
  const parted = [];
  let pairs = 0;
  for (const name of programs.keys()) for (const [ending, interpreters] of Object.entries(OF)) {
    // Each way of starting it, each path and each word before meets many of the names.
    const turn = Math.floor(pairs / 5);
    const [interpreter, at, before] = [interpreters[turn % interpreters.length], PATHS[(turn + pairs) % PATHS.length], BEFORE[(turn * 2 + pairs) % BEFORE.length]];
    const script = `${at}${name}.${ending} 198.51.100.7`;
    const [given, byPath] = [look(`${before}${interpreter} ${script}`), look(`${before}${script}`)];
    pairs += 1;
    if (!given.length || JSON.stringify(given) !== JSON.stringify(byPath)) parted.push(`${before}${interpreter} ${script}`);
  }
  assert.ok(pairs >= 200, `${pairs}`);
  assert.deepEqual(parted, []);
  // Through the hook: gate on and off, short and behind a long text.
  const on = authorizedProject({ permissions: null, tests: null });
  const off = authorizedProject({ config: { testAuthorizationGate: { disabled: true, reason: 'personal exercise lab, isolated network', since: '2026-12-01' } }, permissions: null, tests: null });
  for (const [given, byPath] of [['python3 sqlmap.py -u http://198.51.100.7/', './sqlmap.py -u http://198.51.100.7/'], ['perl /opt/nikto/nikto.pl -h 198.51.100.7', '/opt/nikto/nikto.pl -h 198.51.100.7'], ['python3 tools/hydra.py a', 'tools/hydra.py a'], ['node ./responder.js', './responder.js']]) {
    for (const pad of ['', LONG]) {
      const said = [given, byPath].map((c) => { const { denied, reason } = gate(on, pad + c); assert.ok(denied, `${pad.length} ${c}`); return reason.replace(/\d+ characters/, ''); });
      assert.equal(said[0], said[1]);
      const rows = [given, byPath].map((c) => { const before = ledger(off).length; assert.equal(gate(off, pad + c).denied, false); return ledger(off).slice(before).map((r) => [r.program, r.target, r.action.replace(/\d+ characters/, '')]); });
      assert.equal(rows[0].length, 1, given);
      assert.deepEqual(rows[0], rows[1]);
    }
  }
  // A check of the file is no run of it, but what is loaded beside it runs. The message tells who wrote such a script what to do (N33, N34).
  assert.equal(look('node --import ./a.js --check sqlmap.js').length, 1);
  for (const [command, own] of [['tools/hydra.py --dry-run', true], ['python3 tools/hydra.py a', true], ['hydra a', false]]) assert.equal(/If this is a script of your own and not that program, give it another name\./.test(gate(on, command).reason), own, command);
  // Reading such a file, or a name without the ending in this folder that is an ordinary word, starts nothing.
  for (const command of ['cat tools/hydra.py', 'git add ./sqlmap.py', 'npx eslint responder.js', 'python3 -m pytest nmap.py', './empire', 'chmod +x nikto.pl', 'bun run hydra', 'bun add nmap', 'deno task nmap', 'python3 -u manage.py nmap.py', 'ruby -I lib app.rb nmap.rb', 'node --check src/nmap.js', 'php -l src/nmap.php', 'python3 -u tools/fmt nmap.py', 'coverage run -m pytest nmap.py', 'coverage report nmap.py', 'python3 -m pdb app.py nmap.py']) assert.deepEqual(look(command), [], command);
});

test('a record that cannot be written is said to be that, and not a defect or a missing permission (N32)', { skip: process.platform === 'win32' || process.getuid?.() === 0 }, () => {
  const audit = (root) => path.join(root, '.emberdoor', 'audit');
  const spoil = {
    'a file nobody may write': (root) => { fs.mkdirSync(audit(root), { recursive: true }); fs.writeFileSync(path.join(audit(root), 'actions.jsonl'), ''); fs.chmodSync(path.join(audit(root), 'actions.jsonl'), 0o444); },
    'a folder in its place': (root) => fs.mkdirSync(path.join(audit(root), 'actions.jsonl'), { recursive: true }),
    'a link in its place': (root) => { fs.mkdirSync(audit(root), { recursive: true }); fs.symlinkSync(path.join(root, 'elsewhere'), path.join(audit(root), 'actions.jsonl')); },
  };
  for (const [name, change] of Object.entries(spoil)) for (const config of [{}, { testAuthorizationGate: { disabled: true, reason: 'personal exercise lab, isolated network', since: '2026-12-01' } }]) {
    const root = authorizedProject({ config });
    change(root);
    const { denied, reason } = gate(root, 'nmap 192.0.2.5');
    assert.ok(denied, name);
    assert.match(reason, /its line could not be written in the record \.emberdoor.audit.actions\.jsonl \([\s\S]*free space on the disk/, name);
    assert.doesNotMatch(reason, /defect|write the permission/, name);
  }
});
