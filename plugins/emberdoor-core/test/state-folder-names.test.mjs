/**
 * A write under a state folder whose last part the command does not say can be a write to the tenant file, so it is
 * asked unless every value the last part can take is known and is another file. The gate is asked; no command here is run.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { makeRoot, mapLimit, overrideFor, runShell, outcome } from './shell-corpus.mjs';
import { STATE_DIRS } from '../lib/names.mjs';
import { stateName } from '../lib/state-folders.mjs';

const roots = [];
after(() => { for (const r of roots) fs.rmSync(r, { recursive: true, force: true }); });
/** One project per name of the folder, without and with an override. */
const projects = STATE_DIRS.flatMap((state) => [null, { overrides: [overrideFor('protected-path')] }].map((options) => {
  const dir = makeRoot(options ?? {});
  roots.push(dir);
  const made = stateName(dir);
  if (state !== made) fs.renameSync(path.join(dir, made), path.join(dir, state));
  return { dir, state };
}));
const answers = (commands, options = {}) => mapLimit(commands.flatMap((c) => projects.map((p) => [c, p])), 6, async ([c, { dir, state }]) => {
  const o = outcome(await runShell(dir, c.replaceAll('S/', `${state}/`).replaceAll('{ROOT}', dir), options));
  return { c, state, said: o.decision === 'none' ? 'none' : `${o.decision}/${o.rule}`, reason: o.reason };
});
const others = async (commands, wanted, options) => (await answers(commands, options)).filter((a) => !wanted.includes(a.said)).map(({ c, state, said }) => [said, state, c]);
const ASKED = ['ask/protected-path'];
/** Where the name can also be that of a settings file, the stricter rule answers first. */
const STOPPED = [...ASKED, 'deny/emberdoor-config-write'];

describe('a last part that is known only when the shell runs', () => {
  test('a variable, a command, a glob', async () => {
    assert.deepEqual(await others(['echo x > S/d$X', 'echo x > "S/d${X}"', 'cp a.json S/d$X', 'tee S/d$1 < a', 'echo x > S/d$(cat n)', 'echo x > "S/d$(cat n)"', 'echo x > S/d`cat n`', 'echo x > S/deliv*', 'rm S/d?livery.json', 'rm S/d*', 'rm S/{d,x}$X',
      'echo x > {ROOT}/S/d$X', 'echo x > "$PWD/S/d$X"', 'echo x > ./S/d$X', 'cd docs; echo x > ../S/d$X', 'sh -c "echo x > S/d$X"', "sh -c 'echo x > S/d$1' _ a", 'echo x > "S/${X:-d}"elivery.json', 'sed -i s/a/b/ S/d$X'], STOPPED), []);
    assert.deepEqual(await others(['echo x > S/$X', 'echo x > S/$X.json', 'cp a.json "S/$X"', 'X=$(cat n); echo x > "S/$X"'], STOPPED), []);
  });
  test('a value that is known only in part', async () => {
    assert.deepEqual(await others(['X=a; X=$(cat n); echo x > S/d$X', 'X=a; read X; echo x > S/d$X', 'X=a; read -r Y X < n; echo x > S/d$X', 'X=a; printf -v X %s b; echo x > S/d$X', 'for f in 1 2 3 4 5 6 7 8 elivery.json; do echo x > S/d$f; done', 'for f in elivery.json 1 2 3 4 5 6 7 8; do echo x > S/d$f; done',
      `X=${'a'.repeat(1100)}; X=b; echo x > S/d$X`, 'X=a; Y=$Z; X=$Y; echo x > S/d$X', 'X=a; eval "$(cat n)"; echo x > S/d$X', 'X=e; X+=livery.json; echo x > S/d$X', 'X=elivery.json; echo x > S/d$X', 'for f in a $(cat n); do echo x > S/d$f; done', 'for f in *.json; do echo x > S/d$f; done', 'F=d$(cat n); echo x > S/$F', 'F=a.md; F=d$(cat n)$(cat m); echo x > S/$F', 'F=$(cat n).json; echo x > S/$F', 'F=$(cat n)$(cat m); echo x > S/scratch/$F', 'F=$(cat n).md; read F; echo x > S/$F'], STOPPED), []);
  });
  test('a name or a value that a builtin takes from an unknown word', async () => {
    const gives = ['export $(cat n)', 'readonly $(cat n)', 'local $(cat n)', 'declare "$(cat n)"', 'typeset -g "X$(cat n)"', 'export "$V"', 'export "$N=e"', 'declare -x `cat n`', 'printf -vX %s "$V"', 'printf -v "$N" %s "$V"', 'printf -v"$N" %s "$V"', 'read $N', 'read -r "$N" < n', 'read -raX < n', 'read -aX < n', 'read -p "$V" $N', 'read X<<<"$V"', 'read -r Y "${N}" <<< "$V"', 'mapfile -t "$N" < n'];
    assert.deepEqual(await others(gives.map((g) => `X=a; ${g}; echo x > S/d$X`), STOPPED), []);
    assert.deepEqual(await others(['export Y', 'export Y=b', 'export Y="$(cat n)"', 'read -r Y < "$N"', 'read -p "$V" Y', 'read -t $V -r Y', 'printf %s "$V"', 'printf -v Y %s "$V"', 'declare -a Y', 'export Y > "$N.log"'].map((g) => `X=a; ${g}; echo x > S/del$X`), ['none']), []);
  });
  test('a folder in between that can be nothing, or can lead back', async () => {
    assert.deepEqual(await others(['echo x > S/$D/delivery.json', 'echo x > S/$D/d$X', 'echo x > S/scratch/$X', 'cp a "S/memory/$(cat n)"', 'cd S/scratch && echo x > $X'], STOPPED), []);
  });
  test('a known start that is a folder, there or made by the command: what follows can be a path', async () => {
    for (const { dir, state } of projects) {
      fs.mkdirSync(path.join(dir, state, 'scratch', 'h-'), { recursive: true });
      try { fs.symlinkSync(path.join(dir, state, 'scratch'), path.join(dir, 'docs', 'link'), 'junction'); } catch (err) { if (!['EPERM', 'EACCES', 'ENOSYS', 'EEXIST'].includes(err.code)) throw err; }
    }
    const linked = projects.every(({ dir }) => fs.existsSync(path.join(dir, 'docs', 'link')));
    for (const file of ['delivery.json', 'config.json', 'overrides.json']) {
      assert.deepEqual(await others(['echo x > "S/scratch$X"', 'echo x > S/scratch$X', 'cp a.json "S/scratch$(cat n)"', 'rm "S/scratch/h-$X"', 'echo x > "S/scratch/h-$X"', 'X=$(cat n); echo x > "S/scratch$X"', 'F=S/scratch$(cat n); echo x > "$F"', 'cd S/; echo x > "scratch$X"', 'echo x > "S/scratch/.$X"', "sh -c 'echo x > S/scratch$1' _ a",
        `echo x > "S/scratch$X/${file}"`, `echo x > "S/scratch/$X/../${file}"`, `echo x > "S/scratch/$X/$Y/../${file}"`, `echo x > "S/scratch/$X/../../${file}"`, `echo x > "S/scratch/h-$X/${file}"`, `cp a.json "S/$(cat n)/../${file}"`, `echo x > "{ROOT}/S/scratch$X/${file}"`,
        `mkdir -p S/m-; echo x > "S/m-$X/${file}"`, 'mkdir S/m-; echo x > "S/m-$X"', 'D=S/m-; mkdir -p "$D/k"; echo x > "S/m-$X"', 'mkdir -p S/m-/{a,b}; echo x > "S/m-$X"', 'cp -r docs S/m-; echo x > "S/m-$X"', 'echo x > "S/scr$X"', 'echo x > S/s$X', `echo x > "S/scr$X/${file}"`, `echo x > "S/scr$X/../${file}"`, 'echo x > "S/scratch/h$X"', 'mkdir -p S/many/k; echo x > "S/ma$X"', 'mkdir S/many; echo x > "S/m$X"', 'echo x > S/sc*$X', 'cd S/ && mkdir m- && echo x > "m-$X"',
        ...(linked ? ['echo x > "docs/link$X"', `echo x > "docs/link$X/${file}"`, 'ln -s ../S/scratch docs/l2; echo x > "S/scratch$X"'] : [])], STOPPED), []);
    }
    assert.deepEqual(await others(['echo x > "S/scratch$X.md"', 'echo x > "S/scratch-notes-$X.md"', 'echo x > "S/scr$X.md"', 'echo x > "S/n-$X"', 'echo x > "S/scratch/new/h$X"', 'mkdir S/many; echo x > "S/n-$X"', 'echo x > "S/scratch/m-$X"', 'echo x > "S/scratch$X/a.txt"', 'X=1; echo x > "S/scratch$X"', 'echo x > "docs$X"', 'mkdir S/scratch/k; echo x > "S/scratch/m-$X"', 'echo x > "S/scratch/$X/../a.md"', 'X=a; echo x > "S/scratch/$X/../config.json"'], ['none']), []);
  });
  test('a folder that cannot be listed, or holds too much, can hold any name', async (t) => {
    const { dir, state } = projects[0];
    const wide = path.join(dir, state, 'scratch', 'wide');
    fs.mkdirSync(wide);
    for (let i = 0; i <= 4000; i += 1) fs.writeFileSync(path.join(wide, `f${i}`), '');
    const said = async (command) => outcome(await runShell(dir, command)).decision;
    assert.equal(await said(`echo x > "${state}/scratch/wide/n-$X"`), 'ask');
    assert.equal(await said(`echo x > "${state}/scratch/wide/n-$X.md"`), 'none');
    fs.rmSync(wide, { recursive: true });
    if (process.platform === 'win32' || process.getuid?.() === 0) return t.skip('folders can always be listed here');
    fs.mkdirSync(wide, { mode: 0o300 });
    assert.equal(await said(`echo x > "${state}/scratch/wide/n-$X"`), 'ask');
    return fs.rmdirSync(wide);
  });
  test('in PowerShell', async () => {
    assert.deepEqual(await others(['Set-Content -Path S/d$X -Value x', '"x" | Out-File "S/d$X"'], STOPPED, { shell: 'powershell' }), []);
  });
  // `decisions.jsonl` is a settings file too, and those are refused by their first letters, whatever the value is.
  test('a start of the name of decisions.jsonl is refused like one of a settings file', async () => {
    assert.deepEqual(await others(['echo x > S/d$X', 'X=ay.txt; echo x > S/d$X'], ['deny/emberdoor-config-write']), []);
  });
  test('the reason names the file it can be, and offers no override', async () => {
    for (const a of await answers(['echo x > S/del$X'], { event: 'PreSkillShellCommand' })) {
      assert.equal(a.said, 'deny/protected-path');
      assert.ok(a.reason.includes(`${a.state}/delivery.json`), a.reason);
      assert.doesNotMatch(a.reason, /overrides\.json/);
    }
  });
});

test('a file of metrics whose name is computed is asked', async () => {
  assert.deepEqual(await others(['echo x >> S/metrics/$(date +%F).jsonl', 'echo x > "S/metrics/$(date +%F).json"'], ASKED), []);
});

describe('a last part that is known, or that can be no such file', () => {
  test('passes', async () => {
    assert.deepEqual(await others(['X=ay.txt; echo x > S/del$X', 'for f in ay.txt ow.md; do echo x > S/del$f; done', 'X=a; echo x > S/scratch/$X', 'for f in a b; do echo x > S/scratch/$f; done', 'X=a.md; echo x > "S/scratch/${X%.md}"',
      'echo x > S/scratch/$X.md', 'echo x > "S/scratch/$(date +%F).log"', 'echo x > S/scratch/$(date +%F).log', 'echo x > S/scratch/n-$X', 'cd S/scratch; F=a/$(date +%F-%H%M).html; cp page.html $F; echo $PWD/$F', 'cd S/scratch; for s in a b; do echo "$s $(grep -o "\\], *\\[[^]]*<b>\\|\', \'<b>" x/$s.js | wc -l) $(ls -l x/$s.js | awk \'{print $8}\')"; done', 'F=$(date +%F).md; G=n-$F; echo x > "S/scratch/$G"', 'F=$(cat n)-$(cat m); echo x > S/scratch/$F', 'F="a-$(date +%F).md"; echo x > S/scratch/$F', 'echo x > S/runbooks/$X.md', 'echo x > S/scratch/a.txt', 'rm S/scratch/*.log', 'cat S/d$X', 'echo x > docs/d$X', 'echo x > "$X"', 'cat S/delivery.json > $X.txt'], ['none']), []);
  });
});
