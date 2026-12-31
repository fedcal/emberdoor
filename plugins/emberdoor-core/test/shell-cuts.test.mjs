/**
 * A file name cut out of the value of a variable, or changed in it: `${X%.bak}`, `${X#…}`, `${X/a/b}`, `${X:0:n}`.
 * The gate is asked; no command here is run. D/ stands for the folder of the settings.
 */
import './fixtures/own-home.mjs';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { STATE_DIRS } from '../lib/switchboard-write.mjs';
import { withCuts } from '../lib/shell-cuts.mjs';
import { ask, askInTime, failing } from './shell-gate-fixture.mjs';

const everywhere = (list) => STATE_DIRS.flatMap((d) => list.map((c) => c.replaceAll('D/', `${d}/`)));
const settingsPass = (said) => !said.includes('-config-write');

describe('the settings, by a name that is cut or changed', () => {
  test('the value is given in the command: refused', async () => {
    assert.deepEqual(await failing(everywhere([
      'X=D/config.bak; cat $X > ${X%.bak}.json', 'X=D/config.json.bak; cp $X ${X%.bak}', 'X=D/config.json.bak; cp $X "${X%.*}"', 'X=E/D/config.yaml; cat a > ${X%.yaml}.json', 'X=D/overrides.json.2026; mv $X ${X%.*}',
      'for f in D/config.bak; do cp $f ${f%.bak}.json; done', 'for f in D/*.bak; do cp $f ${f%.bak}; done', 'for f in D/*; do cp $f ${f%.json.bak}.json; done', 'X=D/approvals.old; X=${X%.old}; cat a > $X.json', 'X=D/config.bak; Y=${X%.bak}; cat a > $Y.json',
      'X=old/D/config.json; cat a > ${X#old/}', 'X=a/b/D/config.json; cat a > ${X##a/*/b/}', 'X=a/b/config.json; cat a > D/${X##*/}', 'X=a/D/config.json; cat a > ${X#*/}',
      'X=D/config.bak; cat a > ${X/bak/json}', 'X=D/config.bak; cat a > ${X/%bak/json}', 'X=D/c-o-nfig.json; cat a > ${X//-/}', 'X=xD/config.json; cat a > ${X/#x/}', 'X=D/config.bak; cat a > ${X/.b*/.json}', 'X=D/scratch/config.json; cat a > ${X/scratch\\//}',
      'X=D/config.json.bak; cat a > ${X:0:${#X}-4}', 'X=D/config.json.bak; cat a > "${X:0: -4}"', 'X=zzD/config.json; cat a > ${X:2}', 'E=.bak; X=D/config.json.bak; cat a > ${X%$E}', 'X=D/config.json.bak; cat a > ${X%$E}',
      'X=D/config.bak; cat a > ${X:r}.json', 'X=D/config.bak; cat a > $X:r.json', 'X=D/scratch/n.md; cat a > ${X:h:h}/config.json', 'P=D/scratch; cat a > ${P%/*}/config.json', 'X=D/config.a.b; cat a > ${${X%.b}%.a}.json',
      'X=D/CONFIG.JSON; cat a > ${X,,}', 'Y=D/config.bak; X=$Y; cat a > ${X%.bak}.json', 'X="${1:-D/config.bak}"; cat a > "${X%.bak}.json"', 'X=D/config.bak; tee ${X%.bak}.json < a', "X=D/config.bak; sed -i '' s/a/b/ ${X%.bak}.json", 'X=D/config.bak; rm ${X%.bak}.json',
      'f() { Y=${X%.bak}; cat a > $Y.json; }; X=D/config.bak; f', "X=D/config.bak; sh -c \"cat a > ${X%.bak}.json\"",
    ]), settingsPass), []);
  });

  test('the value comes from an argument or from a list: refused', async () => {
    assert.deepEqual(await failing(everywhere([
      'r() { cp "$1" "${1%.bak}"; }; r D/config.json.bak', 'r() { mv $1 ${1/old-/}; }; r D/old-config.json', 'ls D/*.bak | while read f; do mv $f ${f%.bak}; done', 'for f in $(ls D/*.bak); do mv $f ${f%.bak}; done', 'set -- D/config.bak; cat a > ${1%.bak}.json', 'cd "$(cat where)"; for f in *.bak; do cat $f > ${f%.bak}; done; ls D/', 'cd "$(cat where)"; for f in *.bak; do cat $f > ${f%.bak}.json; done',
    ]), settingsPass), []);
  });
});

test('a lock file or a workflow: asked about', async () => {
  assert.deepEqual(await failing(['X=yarn.lock.bak; cp a ${X%.bak}', 'X=yarn.txt; cat a > ${X%.txt}.lock', 'for f in .github/workflows/ci.yml.off; do cat a > ${f%.off}; done', 'X=old-yarn.lock; cat a > ${X#old-}', 'X=yarn.bak; cat a > ${X/bak/lock}', 'X=yarn.lock.bak; cat a > ${X:0:9}',
    'X=yarn.lock.bak; X=${X%.bak}; cat a > $X', // The results of cuts push no default out.
    'for f in a0.md a1.md a2.md a3.md a4.md a5.md a6.md a7.md; do o=${f%.md}; done; o=${1:-yarn.lock}; echo x > $o', 'o=${1:-yarn.lock}; for f in a0.md a1.md a2.md a3.md a4.md a5.md a6.md a7.md; do o=${f%.md}; done; echo x > $o', 'for f in a0 a1 a2 a3; do o=${f%$E}; done; o=${1:-yarn.lock}; echo x > $o', 'for f in a0.md a1.md a2.md a3.md a4.md a5.md a6.md a7.md; do o=${f%.md}; done; o=${1:-.github/workflows}; echo x > $o/ci.yml'], (said) => !/"permissionDecision":"ask"/.test(said)), []);
});

test('ordinary commands pass', async () => {
  assert.deepEqual(await failing([...everywhere([
    'X=D/scratch/a.md; cat a > ${X%.md}.txt', 'for f in D/scratch/*.bak; do cat a > ${f%.bak}; done', 'X=D/config.json; echo "${X%.json}"', 'ls D/scratch; f=docs/a.md; cat a > ${f%.md}.txt', "X=docs/a.md; sh -c \"cat a > ${X%.md}.txt\"",
  ]), 'for f in docs/*.md; do cat $f > ${f%.md}.txt; done', 'for f in *.png; do convert "$f" "out/${f%.png}.webp"; done', 'X=docs/a.md; cat a > ${X/docs/dist}', 'X=docs/a.md; cat a > ${X:0:6}.txt', 'cd "$(cat where)"; for f in *.html; do cat $f > ${f%.html}.txt; done', 'V=v1.2.3; echo "${V#v}" > version.txt', 'while read f; do cat "$f" > "${f// /_}"; done < list.txt',
  'r() { cat "$1" > "${1%.bak}"; }; r docs/a.md.bak', 'X=yarn.lock; echo ${X%.lock}', 'X=config.bak; cat $X > ${X%.bak}.json', 'B=${GITHUB_REF##*/}; git push origin "$B"', 'cat a > "${TMPDIR%/}/a.txt"', 'S=${0%/*}; cat a > "$S/out.txt"'], (said) => said !== ''), []);
});

describe('what a cut leaves', () => {
  const cut = (word, value) => withCuts(word, new Map([['X', [value]]]));
  const is = (word, value, ...expected) => test(`${word} of ${value}`, () => assert.deepEqual(cut(word, value), expected));
  is('${X%.bak}', 'a.b.bak', 'a.b');
  is('${X%.*}', 'a.b.c', 'a.b');
  is('${X%%.*}', 'a.b.c', 'a');
  is('${X#*/}', 'a/b/c', 'b/c');
  is('${X##*/}', 'a/b/c', 'c');
  is('${X%.no}', 'a.b', 'a.b');
  is('${X%[ab].t?t}', 'xa.txt', 'x');
  is('${X/b/z}', 'abcb', 'azcb');
  is('${X//b/z}', 'abcb', 'azcz');
  is('${X//b}', 'abcb', 'ac');
  is('${X/b*/z}', 'abcb', 'az');
  is('${X/#a/z}', 'aa', 'za');
  is('${X/%a/z}', 'aa', 'az');
  is('${X/\\//-}', 'a/b/c', 'a-b/c');
  is('${X:1}', 'abcd', 'bcd');
  is('${X:1:2}', 'abcd', 'bc');
  is('${X: -2}', 'abcd', 'cd');
  is('${X:0:-1}', 'abcd', 'abc');
  is('${X:t:r}', 'a/b.c', 'b');
  is('${X%$Y}', 'a/b.c', 'a/b.c', 'a/$?');
  is('${X}', 'a');
  is('${Y%.a}', 'a');
});

test('many cuts are read in time', async () => {
  const value = 'a.'.repeat(400);
  for (const part of ['${X%', '${X%.*}', '${X//*a*a*b/', '${X/a*a*b/c} ', 'cat a > ${X//*a*a*b/c}; ', 'X=${X%a}; ', 'cat a > ${${X%.b}%.a}; ', '$X:r:r:r ']) {
    assert.ok((await askInTime(`X=${value}; cat a > ${part.repeat(Math.floor(90_000 / part.length))}`, 5000)).ok, part);
  }
});
