/**
 * The gate of active tests on long commands (M34, N25). A hook that is stopped at its time limit decides nothing, so the reader's
 * work must grow with the length and no faster. Compared by processor time at two sizes, never by the clock: a busy machine changes nothing.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { startBudget, stopBudget } from '../lib/judge-budget.mjs';
import { findRuns, mayStart } from '../lib/test-authorization/command-runs.mjs';
import { gateTools as kernel } from '../lib/test-authorization.mjs';
import { loadPrograms } from '../lib/test-authorization/programs.mjs';
import { authorizedProject, gate, planned } from './authorization-fixture.mjs';

const programs = loadPrograms();
const long = (unit, length) => {
  let text = '';
  for (let i = 0; text.length < length; i += 1) text += typeof unit === 'function' ? unit(i) : unit;
  return `${text}\nls src/nmap`;
};
/** Milliseconds of processor time, the least of three. */
function cost(text) {
  const once = () => {
    const from = process.cpuUsage();
    if (mayStart(text, programs)) findRuns(text, {}, programs, kernel);
    const { user, system } = process.cpuUsage(from);
    return (user + system) / 1000;
  };
  return Math.min(once(), once(), once());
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
    // A second look before a verdict: the first runs also pay for the compiler.
    const ratio = () => cost(wrap(4 * SMALL)) / Math.max(cost(wrap(SMALL)), NOISE);
    let least = ratio();
    if (least >= 6) least = Math.min(least, ratio());
    if (least >= 6) slow.push(`${name}: ${least.toFixed(1)}`);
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
  // The way out it names is about the size, not about a permission that may be there; and the gate switched off changes nothing (N28).
  assert.match(why(long('echo a\n', 64_001)), /What to do: split it into shorter commands/);
  assert.doesNotMatch(why(long('echo a\n', 64_001)), /write the permission/);
  const off = authorizedProject({ config: { testAuthorizationGate: { disabled: true, reason: 'personal exercise lab, isolated network', since: '2026-12-01' } } });
  assert.equal(gate(off, 'nmap 192.0.2.5').denied, false);
  assert.match(gate(off, long('echo a\n', 64_001)).reason, /refused also when/);
  assert.match(why(long('sudo ', 60_000)), /takes more work to read[\s\S]*split it into shorter commands/);
  assert.match(why(long((i) => `nmap 192.0.2.5 -p ${i}\n`, 2_000)), /runs of an active test, and this gate judges at most 50/);
  assert.equal(gate(root, long('echo hello world\n', 63_000)).denied, false);
  // A long command that names none of the programs is not read at all.
  assert.equal(gate(root, 'echo a\n'.repeat(60_000)).denied, false);
});
