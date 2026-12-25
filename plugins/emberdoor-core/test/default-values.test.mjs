/**
 * A file name written inside a `${…}`: as the default of a variable, or as its replacement.
 * The gate is asked; no command here is run. D stands for the folder of the settings, S for a settings file in it.
 */
import './fixtures/own-home.mjs';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { STATE_DIRS, namesSwitchboard } from '../lib/switchboard-write.mjs';
import { mentionsSwitchboard } from '../lib/switchboard-reads.mjs';
import { filledIn, valuesOf } from '../lib/shell-values.mjs';
import { ask, failing } from './shell-gate-fixture.mjs';

const FILES = ['config.json', 'overrides.json', 'approvals.json'];
const everywhere = (list) => STATE_DIRS.flatMap((d) => list.map((c) => c.replace(/\bS\b/g, `${d}/config.json`).replaceAll('D/', `${d}/`)));

/** Ways to give the name. */
const OPERATORS = [':-', '-', ':=', '=', ':+', '+', ':?', '?', '%', '%%', '#', '##', '/x/', '//x/', '/#/', '/%/'];

describe('a settings file named inside an expansion', () => {
  test('is written: refused, with every operator, folder and file', async () => {
    const commands = STATE_DIRS.flatMap((d) => FILES.flatMap((f) => OPERATORS.map((o) => `cat notes.md > "\${CFG${o}${d}/${f}}"`)));
    assert.deepEqual(await failing(commands, (said) => !said.includes('-config-write')), []);
  });

  test('is written in other ways: refused', async () => {
    const commands = everywhere([
      'CFG="${1:-S}"; cat notes.md > "$CFG"', 'CFG=${1:-S}\ncp notes.md $CFG', 'cp notes.md ${CFG:-S}', 'tee ${CFG:-S} < notes.md', 'rm ${CFG:-S}', 'rm -f "${CFG-S}"',
      "sed -i '' s/a/b/ ${CFG:-S}", 'mv notes.md "${CFG:-S}"', 'cat notes.md >> ${CFG:-S}', 'cat notes.md > ${1:-${CFG:-S}}', 'cat notes.md > "${CFG:-"S"}"', "cat notes.md > ${CFG:-'S'}",
      'cat notes.md > ${CFG:-$HOME/S}', 'cat notes.md > ${CFG:-docs/../S}', 'cat notes.md > ${LIST[0]:-S}', 'cat notes.md > ${@:-S}', 'cat notes.md > ${CFG:-D/con*}', 'cat notes.md > ${ROOT:-.}/S',
      'cat notes.md > ${DIR:-D/}config.json', 'cat notes.md > ${DIR:-D/x/..}/config.json', 'cat notes.md > ${:-S}', 'cat notes.md > ${(e)CFG:-S}', 'cat notes.md > ${${CFG}:-S}', 'cat notes.md > ${CFG::=S}',
      ': "${CFG:=S}"; cat notes.md > "$CFG"', 'w() { cat notes.md > "${1:-S}"; }; w', "sh -c 'cat notes.md > ${1:-S}'", 'bash -c "cat notes.md > \\${1:-S}"', 'export CFG=${CFG:-S}; prog',
      "python3 -c \"import os; os.system('cat notes.md > ${F:-S}')\"", 'cat notes.md > ${CFG:-$B/config.json}', 'ln -sf notes.md ${CFG:-S}', 'dd if=notes.md of=${CFG:-S}',
    ]);
    assert.deepEqual(await failing(commands, (said) => !said.includes('-config-write')), []);
  });

  test('is only read: passes', async () => {
    const commands = everywhere(['cat ${CFG:-S}', 'cat "${CFG:-S}"', 'jq . ${CFG:-S}', 'CFG="${1:-S}"; cat "$CFG"', 'ls ${DIR:-D/}', '# the default\ncat ${CFG:-S}', 'cat ${CFG:-S}; npm test']);
    assert.deepEqual(await failing(commands, (said) => said !== ''), []);
  });

  test('both functions see it', () => {
    for (const d of STATE_DIRS) {
      for (const o of OPERATORS) {
        const text = `x > \${CFG${o}${d}/config.json}`;
        assert.equal(namesSwitchboard(text), true, text);
        assert.equal(mentionsSwitchboard(text), true, text);
      }
    }
  });
});

describe('another protected file named inside an expansion', () => {
  test('is asked about', async () => {
    const commands = ['cat notes.md > ${F:-yarn.lock}', 'cat notes.md > "${F-yarn.lock}"', 'F="${1:-yarn.lock}"; cat notes.md > "$F"', 'cp notes.md ${F:-yarn.lock}', ': ${F:=yarn.lock}; cat notes.md > $F', 'cat notes.md > ${W:-.github/workflows}/ci.yml',
      'cat notes.md > ${1:-${F:-yarn.lock}}', 'N=yarn; cat notes.md > ${F:-$N.lock}', 'cat notes.md > ${F:+yarn.lock}'];
    assert.deepEqual(await failing(commands, (said) => !/"permissionDecision":"ask"/.test(said)), []);
  });

  test('defaults push out no value that is typed', async () => {
    const more = Array.from({ length: 9 }, (_, i) => `F=\${A:-x${i}.txt}`).join('; ');
    assert.match(await ask(`F=yarn.lock; ${more}; cat notes.md > $F`), /"permissionDecision":"ask"/);
  });

  test('the value of the variable counts as well as the default', () => {
    const values = valuesOf([['F=a.txt']], [{ end: ';' }]);
    assert.deepEqual(filledIn('${F:-b.txt}', values).sort(), ['a.txt', 'b.txt']);
    assert.deepEqual(filledIn('${G:-b.txt}', new Map()), ['b.txt']);
    assert.deepEqual(filledIn('${G}', new Map()), []);
  });
});

test('ordinary commands with an expansion pass', async () => {
  const commands = ['echo "${NAME:-nobody}"', 'cat notes.md > ${OUT:-out.txt}', 'OUT="${1:-dist/out.json}"; cat notes.md > "$OUT"', 'PORT=${PORT:-3000} npm start', 'cat ${F%.md}.txt > docs/b.txt', 'for f in docs/*.md; do echo "${f##*/}"; done',
    'cp notes.md "${DEST:-docs}/notes.md"', 'echo ${PATH//:/ }', 'cat notes.md > ${CFG:-config.json}', 'echo "${#NAME}"', 'cat notes.md > "${TMPDIR:-/tmp}/a.md"', 'cd "${ROOT:-.}" && npm test'];
  assert.deepEqual(await failing(commands, (said) => said !== ''), []);
});

test('many expansions are read in time', async () => {
  for (const part of ['${a:-', '${a[', '${(', '${', '${a:-b}', '${a:-$', '}:-', '${a:=b}']) {
    const start = performance.now();
    await ask(`cat notes.md > ${part.repeat(Math.floor(90_000 / part.length))}`);
    assert.ok(performance.now() - start < 5000, part);
  }
});
