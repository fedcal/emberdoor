/** What the shell changes before a program sees it (review of M34, H2). */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { findRuns, mayStart } from '../lib/command-runs.mjs';
import { GATE_MODULES, loadKernel } from '../lib/kernel.mjs';
import { loadPrograms } from '../lib/programs.mjs';

const kernel = await loadKernel({ modules: GATE_MODULES });
const programs = loadPrograms();
const runs = (command, opts = {}) => (mayStart(command, programs) ? findRuns(command, opts, programs, kernel) : []);
const refused = (command, opts) => { const got = runs(command, opts); assert.ok(got.some((r) => r.problem), `every target was read: ${command} ${JSON.stringify(got)}`); };
const reads = (command, targets = ['192.0.2.5']) => assert.deepEqual(runs(command).map((r) => [r.problem, r.targets]), [[null, targets]], command);
/** Either a run at the system outside, which the decision refuses, or a run that cannot be read. */
const seen = (command, opts) => { const got = runs(command, opts); assert.ok(got.some((r) => r.problem || r.targets.some((t) => t.includes('198.51.100.7'))), `not seen: ${command} ${JSON.stringify(got)}`); };

test('a word the shell expands is refused wherever it stands', () => {
  for (const command of ['X="out 198.51.100.7"; nmap -oN $X 192.0.2.5', 'nmap -$X 192.0.2.5', 'nmap -oN {a,198.51.100.7} 192.0.2.5', 'nmap 192.0.2.{5,77}', 'nmap -oN "$X" 192.0.2.5', 'nmap "$@" 192.0.2.5', 'nmap -oN `date` 192.0.2.5',
    'nmap -oN $(date).txt 192.0.2.5', 'nmap -oN * 192.0.2.5', 'nmap -oN a? 192.0.2.5', 'nmap -oN [ab] 192.0.2.5', 'sqlmap -u http://192.0.2.5/?id=1', 'nmap 192.0.2.5 > $(f) 198.51.100.7', 'nuclei -u http://192.0.2.5/ -H "X: $TOKEN"', "nmap -oN $'a' $'\\x24X' 192.0.2.5"]) refused(command);
  refused('nmap @more 192.0.2.5', { pwsh: true });
});

test('the same signs between quotes are letters, and the target is read', () => {
  reads("sqlmap -u 'http://192.0.2.5/?id=1' --batch", ['http://192.0.2.5/?id=1']);
  reads('sqlmap -u "http://192.0.2.5/?id=1" --batch', ['http://192.0.2.5/?id=1']);
  reads("nuclei -u http://192.0.2.5/ -H 'X: $5 {a,b} *'", ['http://192.0.2.5/']);
  reads("sh -c 'nmap 192.0.2.5'");
  reads('nmap 192.0.2.5 2>&1 | tee out.txt');
});

test('a redirection glued to a word does not hide the program or a target', () => {
  for (const command of ['nmap>/dev/null 198.51.100.7', 'nmap 192.0.2.5>out 198.51.100.7', '</dev/null nmap 198.51.100.7', 'nmap 192.0.2.5 <(echo x) 198.51.100.7']) seen(command);
  reads('nmap 192.0.2.5>out.txt');
});
