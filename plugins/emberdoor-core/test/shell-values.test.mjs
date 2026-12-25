/**
 * A file name of which a variable holds a part, and a comment above a plain read (lib/shell-values.mjs).
 * The gate is asked; no command here is run. D stands for the folder of the settings.
 */
import './fixtures/own-home.mjs';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { STATE_DIRS, tokenize } from '../lib/switchboard-write.mjs';
import { filledIn, valuesOf } from '../lib/shell-values.mjs';
import { ROOT, STATE, ask, failing } from './shell-gate-fixture.mjs';

const inEveryDir = (list) => STATE_DIRS.flatMap((d) => list.map((c) => c.replaceAll('D/', `${d}/`)));

describe('a target of which the command itself gives the pieces', () => {
  const SETTINGS = ['X=D/config; echo a > $X.json', 'X=D/config; echo a > $X.json; rm -rf src', 'X=D/over; echo a > ${X}rides.json', 'X="D/config"; echo a > "${X}.json"', 'X=./D/config; echo a >> $X.json', 'X=D/config\necho a > $X.json',
    'export X=D/config; echo a > $X.json', 'f() { local X=D/config; echo a > $X.json; }; f', 'readonly X=D/approvals; echo a > $X.json', 'typeset X=D/config; cat b > $X.json', 'X=D/con; X+=fig; echo a > $X.json',
    "X=D/config\ncat > $X.json <<'E'\n{}\nE", 'X=D/config; cat $X.json; echo a > $X.json', 'A=D/con; B=fig.json; echo a > $A$B', 'A=D/con; B=$A; echo a > ${B}fig.json',
    'for n in D/config D/overrides; do echo a > $n.json; done', 'X=(D/config); echo a > $X.json', 'read X <<< D/config; echo a > $X.json', 'set -- D/config; echo a > $1.json', 'true D/config; echo a > "$_.json"',
    'printf -v X %s D/config; echo a > $X.json', 'echo a > $(echo D/config).json', 'w() { cat b > "$1.json"; }; w D/config', 'X=D/config; echo "$(echo a > $X.json)"', 'X=D/config; tee $X.json < b', 'X=D/config; cp b $X.json'];
  test('the settings are refused', async () => {
    assert.deepEqual(await failing(inEveryDir(SETTINGS), (said) => !said.includes('emberdoor-config-write')), []);
  });

  test('a folder reached by another name is looked up on the disk', async (t) => {
    try { fs.symlinkSync(STATE, path.join(ROOT, 'other'), process.platform === 'win32' ? 'junction' : 'dir'); } catch { return t.skip('no links here'); }
    assert.match(await ask('X=other/config; echo a > $X.json'), /emberdoor-config-write/);
  });

  test('the whole name of a settings file after a value nobody knows is refused', async () => {
    assert.deepEqual(await failing(['echo a > ${P}config.json', 'cp b "${P}overrides.json"'], (said) => !said.includes('emberdoor-config-write')), []);
  });

  test('another protected path is asked about', async () => {
    const asked = ['F=package-lock; echo a > $F.json', 'W=.github/workflows; echo a > $W/ci.yml', 'export F=package-lock.json; cp b "$F"', 'for f in yarn poetry; do echo a > $f.lock; done', 'F=yarn.lock; echo x > "$F"', 'W=.github/workflows/ci.yml; cat a > "$W"', 'for w in .github/workflows/*.yml; do sed -i "" s/a/b/ "$w"; done'];
    assert.deepEqual(await failing(asked, (said) => !said.includes('protected-path')), []);
  });

  test('ordinary names in variables go on', async () => {
    const fine = ['X=docs/config; echo a > $X.json', 'for f in a b; do echo a > $f.json; done', 'for f in *.yml; do cat $f > ${f%.yml}.json; done', 'OUT=$(mktemp); echo a > $OUT; cat $OUT', 'echo a > ${D}tsconfig.json',
      'N=1; echo a > docs/report-$N.json', 'X=D/scratch/notes; echo a > $X.json', 'X=D/config; cat $X.json', 'X=D/config; cat $X.json > docs/copy.txt', 'V=1.2.3; echo "$V" > docs/version'];
    assert.deepEqual(await failing(inEveryDir(fine), Boolean), []);
  });
});

test('values: every one of a name, those built from others, and no more than a few', () => {
  const read = (cmd, word) => { const { segments, meta } = tokenize(cmd); return filledIn(word, valuesOf(segments, meta)); };
  assert.deepEqual(read('A=x; A=y', '$A.z').sort(), ['x.z', 'y.z']);
  assert.deepEqual(read('A=x; B=${A}y', '"$B"'.replaceAll('"', '')), ['xy']);
  assert.deepEqual(read('A=x; A+=y', '$A').sort(), ['x', 'xy']);
  assert.deepEqual(read('A=$(ls)', '$A.z'), []);
  assert.deepEqual(read('A=x', 'plain'), []);
  assert.deepEqual(read('A=$B; B=$A', '$A'), []);
  assert.ok(read(Array.from({ length: 500 }, (_, i) => `A=${i}`).join(';'), '$A$A$A$A').length <= 16);
});

describe('a comment on a line of its own', () => {
  const PLAIN = ['# show the settings\ncat D/config.json', "# what's there\ncat D/config.json", '\n  # one\n# two\njq . D/overrides.json', '# not D/config.json\nnpm test > out.txt'];
  test('leaves a plain read alone', async () => {
    assert.deepEqual(await failing(inEveryDir(PLAIN), Boolean), []);
  });
  test('hides no write', async () => {
    const WRITES = ["# what's there\ncp a D/config.json", '# a\ncat b > D/config.json', '# a \\\ncp a D/config.json', "echo '\n# a'; cp a D/config.json -S x", "cat <<'E' | sh\n# a\ncp a D/config.json\nE", '# a\nsort $V D/config.json',
      "echo $'\\'\n# '; cp a D/config.json #'"];
    assert.deepEqual(await failing(inEveryDir(WRITES), (said) => !said.includes('emberdoor-config-write')), []);
  });
});
