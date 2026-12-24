/**
 * A write under a state folder whose last part the command does not say can be a write to the tenant file, so it is
 * asked unless every value the last part can take is known and is another file. The gate is asked; no command here is run.
 */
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
  const o = outcome(await runShell(dir, c.replaceAll('{ROOT}', dir).replaceAll('S/', `${state}/`), options));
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
  test('a folder in between that can be nothing, or can lead back', async () => {
    assert.deepEqual(await others(['echo x > S/$D/delivery.json', 'echo x > S/$D/d$X', 'echo x > S/scratch/$X', 'cp a "S/memory/$(cat n)"', 'cd S/scratch && echo x > $X'], STOPPED), []);
  });
  test('in PowerShell', async () => {
    assert.deepEqual(await others(['Set-Content -Path S/d$X -Value x', '"x" | Out-File "S/d$X"'], STOPPED, { shell: 'powershell' }), []);
  });
  test('the reason names the file it can be, and offers no override', async () => {
    for (const a of await answers(['echo x > S/d$X'], { event: 'PreSkillShellCommand' })) {
      assert.equal(a.said, 'deny/protected-path');
      assert.ok(a.reason.includes(`${a.state}/delivery.json`), a.reason);
      assert.doesNotMatch(a.reason, /overrides\.json/);
    }
  });
});

describe('a last part that is known, or that can be no such file', () => {
  test('passes', async () => {
    assert.deepEqual(await others(['X=ay.txt; echo x > S/d$X', 'for f in ay.txt ow.md; do echo x > S/d$f; done', 'X=a; echo x > S/scratch/$X', 'for f in a b; do echo x > S/scratch/$f; done', 'X=a.md; echo x > "S/scratch/${X%.md}"',
      'echo x > S/scratch/$X.md', 'echo x > "S/scratch/$(date +%F).log"', 'echo x > S/scratch/$(date +%F).log', 'echo x > S/scratch/n-$X', 'cd S/scratch; F=a/$(date +%F-%H%M).html; cp page.html $F; echo $PWD/$F', 'cd S/scratch; for s in a b; do echo "$s $(grep -o "\\], *\\[[^]]*<b>\\|\', \'<b>" x/$s.js | wc -l) $(ls -l x/$s.js | awk \'{print $8}\')"; done', 'F=$(date +%F).md; G=n-$F; echo x > "S/scratch/$G"', 'F=$(cat n)-$(cat m); echo x > S/scratch/$F', 'F="a-$(date +%F).md"; echo x > S/scratch/$F', 'echo x > S/runbooks/$X.md', 'echo x > S/scratch/a.txt', 'rm S/scratch/*.log', 'cat S/d$X', 'echo x > docs/d$X', 'echo x > "$X"', 'cat S/delivery.json > $X.txt'], ['none']), []);
  });
});
