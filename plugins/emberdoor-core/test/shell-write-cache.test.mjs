/**
 * A file named by many writes of one command is judged once, and a command with too many names is refused.
 * The gate is asked; no command here is run.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { once } from '../lib/shell-values.mjs';
import { writeNames, protectedGlob } from '../lib/write-rules.mjs';
import { ROOT, STATE, ask } from './shell-gate-fixture.mjs';

/** Names that differ by little, or that an object used as a table would take for its own. */
const ODD = ['a', 'A', './a', 'a/', 'a/../a', 'a//b', 'yarn.lock', 'Yarn.lock', 'yarn.lock ', ' yarn.lock', './yarn.lock', 'docs/../yarn.lock', 'x/yarn.lock', '../yarn.lock', 'caf\u00e9.lock', 'cafe\u0301.lock', 'con\uFB01g.json', '',
  '__proto__', 'constructor', 'toString', 'hasOwnProperty', '$&', '1', '01', 'a\nb', 'a\tb', 'a\u0000b', '*', '[a]', 'linked', 'linked/ci.yml', '.github/workflows/ci.yml', '.GitHub/Workflows/ci.yml', `${STATE}/config.json`];
const PROTECTED = ['**/*.lock', '.github/workflows/**', '*.lock'];

describe('each name is worked out once', () => {
  test('and every name has the answer it has alone, in either order', (t) => {
    fs.mkdirSync(path.join(ROOT, '.github/workflows'), { recursive: true });
    try { fs.symlinkSync(path.join(ROOT, '.github/workflows'), path.join(ROOT, 'linked'), process.platform === 'win32' ? 'junction' : 'dir'); } catch (e) { t.diagnostic(`no link here: ${e.code}`); }
    const policy = { root: ROOT, chain: [ROOT] };
    let asked = 0;
    const names = (file) => writeNames({ policy, stateRoot: ROOT, cwd: ROOT, file: file.replace('\u0000', '') });
    const answer = (file) => ({ ...names(file), hit: protectedGlob(PROTECTED, names(file).names) ?? null });
    for (const list of [ODD, [...ODD].reverse()]) {
      asked = 0;
      const cached = once((file) => { asked += 1; return answer(file); });
      for (const file of [...list, ...list]) assert.deepEqual(cached(file), answer(file), JSON.stringify(file));
      assert.equal(asked, ODD.length);
    }
  });

  test('and the gate says the same about a name written alone or among others', async () => {
    const quoted = (name) => `'${name}'`;
    const said = (text) => (/config-write/.test(text) ? 'settings' : /"permissionDecision":"(\w+)"/.exec(text)?.[1] ?? 'pass');
    const names = ODD.filter((n) => n && !/[\u0000\n*[]/.test(n));
    const others = ['a', 'docs/b.md', 'x/y.txt'].map((n, i) => `echo ${i} > ${quoted(n)}`).join('; ');
    for (const name of names) {
      const alone = said(await ask(`echo 1 > ${quoted(name)}`));
      const twice = `echo 1 > ${quoted(name)}; echo 2 > ${quoted(name)}`;
      for (const command of [`${others}; ${twice}; ${others}`, `${twice}; ${others}`, `X=${quoted(name)}; ${others}; echo 1 > "$X"; echo 2 > "$X"`]) assert.equal(said(await ask(command)), alone, JSON.stringify(command));
    }
  });

  test('the folder a relative name starts from is part of the name', async () => {
    assert.match(await ask('cd docs; echo 1 > a/ci.yml; cd ..; cd .github/workflows; echo 2 > a/ci.yml'), /"permissionDecision":"ask"/);
    assert.match(await ask(`cd docs; echo 1 > config.json; cd ../${STATE}; echo 2 > config.json`), /config-write/);
    assert.match(await ask(`X=config.json; cd docs; echo 1 > $X; cd ../${STATE}; echo 2 > $X`), /config-write/);
  });
});

describe('a long command', () => {
  const values = ['A', 'B', 'C'].map((v) => Array.from({ length: 8 }, (_, i) => `${v}=q/${v}${i};`).join('')).join('');
  const many = (unit) => values + Array.from({ length: Math.floor(75_000 / unit.length) }, (_, i) => unit.replaceAll('@', String(i))).join('');
  const SHAPES = ['echo @ > z/$A/$B/y/f;', 'echo @ > ${A:-o}/${B:-c}/z/f;', 'echo @ > z/${A:-$B}/${B%.x}/y/${C:-d}f;', 'echo > z/${A%@}/${B%.x}/y/@;', 'echo > z/${A:-$B}/y/${C:-d}/@;'];
  test('is judged well before the limit of the hook', async () => {
    for (const shape of SHAPES) {
      const start = performance.now();
      await ask(many(shape));
      assert.ok(performance.now() - start < 10_000, shape);
    }
  });

  test('with more names than can be judged is refused', async () => {
    assert.match(await ask(many('echo > z/${A%@}/$B/f;')), /config-write/);
    assert.equal(await ask(`${values}echo > z/\${A%1}/$B/f; echo > z/\${A%2}/$B/f`), '');
  });
});
