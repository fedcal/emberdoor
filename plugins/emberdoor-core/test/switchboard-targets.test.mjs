/**
 * The files a command writes, as lib/switchboard-write.mjs judges them (ROADMAP M95).
 *
 *  - Each target is judged once. "No directory given" and a directory with an odd name, such as
 *    `undefined`, are different targets, and judging once gives the answer of judging every time.
 *  - A path of two or more unknown parts may be a configuration file, so it is refused. One variable
 *    alone passes, as the target of a redirection does.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { eachOnce, writesLayerTarget as writesSwitchboard } from '../lib/layer-targets.mjs';
import { writesLayer } from '../lib/layer-command.mjs';
import { projectAt } from './fixtures/released-refusals.mjs';

const base = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-targets-')));
after(() => fs.rmSync(base, { recursive: true, force: true }));
const root = projectAt(base);
const refused = (c) => writesLayer(c, root, { governing: [root] }) !== false;
const passing = (commands) => commands.filter((c) => !refused(c));

const ODD = ['undefined', 'null', '', ' ', 'a b', '__proto__', 'constructor', 'toString', 'NaN', '0', 'a\0b', '","', '[object Object]', 'config.json'];

describe('each written file is judged once', () => {
  test('no two different targets are taken for one, whatever their names', () => {
    const directories = [undefined, null, ...ODD];
    const pairs = ODD.flatMap((word) => directories.map((dir) => [word, dir]));
    assert.deepEqual(eachOnce([...pairs, ...pairs]), pairs);
    const plain = (list) => list.filter(([w, d], i) => list.findIndex(([x, y]) => Object.is(w, x) && Object.is(d, y)) === i);
    const short = ODD.flatMap((word) => [[word], [word, undefined], [word, 'undefined'], [word, null], [word, 'null']]);
    assert.deepEqual(eachOnce(short).map(([w, d]) => [w, d]), plain(short).map(([w, d]) => [w, d]));
  });

  test('a redirection is judged beside an extraction into a directory with an odd name', () => {
    const names = ODD.filter((n) => !n.includes('\0')).map((n) => (/^[\w.]+$/.test(n) ? n : `'${n}'`));
    const commands = names.flatMap((n) => [`tar -xf a.tar -C ${n} config.json`, `unzip a.zip config.json -d ${n}`])
      .flatMap((c) => ['>', '2>', '&>'].flatMap((to) => ['cd "$X"', 'cd -'].map((cd) => `${cd}; ${c} ${to} config.json`)));
    // Read plainly, the redirection alone decides: a call that has nothing else is refused.
    assert.equal(writesSwitchboard('cd "$X"; true > config.json', root), true);
    assert.deepEqual(commands.filter((c) => !writesSwitchboard(c, root)), []);
    assert.deepEqual(passing(commands), []);
  });

  test('a repeated word does not hide the last one', () => {
    for (const n of ODD.filter((x) => /^\w+$/.test(x))) {
      const many = `${n} `.repeat(90);
      assert.deepEqual(passing([`rm ${many}.emberdoor/config.json`, `tee ${many}.emberdoor/config.json`, `rm -rf ${many}.emberdoor`]), []);
      assert.deepEqual(passing([`rm ${many}notes.txt`]), [`rm ${many}notes.txt`]);
    }
  });
});

describe('a target the shell fills in', () => {
  test('two or more unknown parts are refused', () => {
    assert.deepEqual(passing([
      ...['"$D/$F"', '"$PWD/$F"', '"$CLAUDE_PROJECT_DIR/$F"', '"${D}/${F}"', '"$A/$B/$C"', '"$D"/', '"$D/"', '"$A$B"'].map((to) => `cp "$S" ${to}`),
      ...['echo x > "$D/$F"', 'rm "$D/$F"', 'mv "$S" "$D/$F"', 'echo x | tee "$D/$F"', 'ln -sf "$S" "$D/$F"', "sed -i 's/a/b/' \"$D/$F\""],
      'while read -r D F; do cp "$S" "$D/$F"; done < n.txt',
      'cp "$X/$S" "$D"', 'cp "$A" "$B" "$D"', 'cp -t "$D" "$S"', 'cp -R "$S" "$D"', 'ln -s "$S" "$D"', 'rsync "$S" "$D"',
    ]), []);
  });

  test('one variable alone passes, as a redirection to it does', () => {
    const one = ['echo x > "$DEST"', 'cp a.txt "$DEST"'];
    assert.deepEqual(passing(one), one);
    // With an unknown source as well, the name of the file in a directory is unknown too.
    assert.deepEqual(passing(['cp "$SRC" "$DEST"', 'mv "$A" "$B"', 'for f in a b; do cp "$f" "${f##*/}"; done']), []);
  });

  test('one variable is refused when the same call names the configuration', () => {
    assert.deepEqual(passing(['T=.emberdoor/config.json; cp "$S" "$T"', 'T=.emberdoor/config.json; echo x > "$T"', 'ls .emberdoor/config.json | while read -r t; do cp "$S" "$t"; done']), []);
  });
});
