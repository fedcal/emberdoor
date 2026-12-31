/**
 * A write to a file that cannot be told, in a command that holds the name of a protected one, is not proven
 * harmless (lib/held-names.mjs). The gate is asked; no command here is run.
 */
import './fixtures/own-home.mjs';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { STATE_DIRS } from '../lib/switchboard-write.mjs';
import { ask, askInTime, failing } from './shell-gate-fixture.mjs';

/** Ways to write to a file whose name only the running shell knows; F is the value. */
const WAYS = ['N=X; X=F.bak; echo x > ${!N}', 'X=F.bak; echo x > ${X%+(.bak)}', 'echo x > $(echo F.bak | sed s/.bak//)', 'P=$(echo F.bak | sed s/.bak//); echo x > "$P"', 'f() { echo x > ${1%+(.bak)}; }; f F.bak', "sh -c 'echo x > $1' _ F", 'for f in F.a F.b; do cp a "${f%?(.a)}"; done',
  'set -- F; shift 0; cp a "${!#}"', 'X=old.F; tee "$(basename "${X#old.}")" < a', "bash <<'E'\nX=F.bak; echo x > ${X%+(.bak)}\nE", 'cp a "$(printf %s ${Q:-F})"', 'cp a "$(echo F.bak | sed s/.bak//)"', 'cp a "`echo F.bak | sed s/.bak//`"'];
const said = (id) => (text) => !text.includes(id);

describe('a target that cannot be told', () => {
  test('is asked about when the command holds the name of a lock file', async () => {
    assert.deepEqual(await failing(WAYS.map((w) => w.replaceAll('F', 'yarn.lock')), said('"permissionDecision":"ask"')), []);
  });
  test('is refused when it holds the name of a settings file, also beside a lock file', async () => {
    const list = STATE_DIRS.flatMap((d) => [...WAYS, 'L=yarn.lock; N=X; X=F.bak; echo x > ${!N}', 'cp a yarn.lock; N=X; X=F.bak; echo x > ${!N}', 'X=F.bak; python3 -c "open(\'${X%.bak}\', \'w\')"'].map((w) => w.replaceAll('F', `${d}/config.json`)));
    assert.deepEqual(await failing(list, said('-config-write')), []);
  });
  test('is asked about when the folder can be a protected one', async () => {
    assert.match(await ask('N=D; D=.github/workflows; echo x > ${!N}/ci.yml'), /"permissionDecision":"ask"/);
  });
  test('passes when it can be no such file', async () => {
    assert.deepEqual(await failing(['cat yarn.lock > "$OUT"', 'X=yarn.lock; cat "$X" > "$OUT.md"', 'V=$(jq -r .version package-lock.json); echo "$V" > "$OUT"', 'S=$(cat yarn.lock); echo "$S" > "$OUT"', 'X=yarn.lock; echo x > "docs/$OUT/a.md"', 'T=$(mktemp); grep a yarn.lock > "$T"',
      'for f in a.md b.md; do cp $f "$D/x"; done', 'X=docs/a.md; cp docs/b.md "$1"', 'L=yarn.lock; echo "$L" > docs/a.md', 'L=yarn.lock; echo "$L" > "docs/$(date +%F).md"', 'git diff -- yarn.lock > "$TMPDIR/d.patch"'], (text) => text !== ''), []);
  });
  test('is judged in time', async () => {
    for (const part of ['X=yarn.lock.bak; echo x > ${!N}; ', 'X=${', '${a-', 'X=a.b.c.d.e.f.g.h; > $1 ', 'X=#.a; > $Q; ', '$(echo # > $Q) ']) {
      const command = Array.from({ length: Math.floor(85_000 / (part.length + 3)) }, (_, i) => part.replaceAll('#', String(i))).join('');
      assert.ok((await askInTime(command, 10_000)).ok, part);
    }
    const [names, targets] = [Array.from({ length: 1600 }, (_, i) => `X=${i}.lock; `), Array.from({ length: 5000 }, (_, i) => `> a${i}$Q; `)];
    assert.ok((await askInTime([...names, ...targets].join(''), 10_000)).ok);
  });
});
