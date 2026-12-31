/**
 * Honest work beside a command that reads Emberdoor's configuration: a copy to a name with a variable in it (issue
 * #294), and a read inside a double-quoted `$(…)` (issue #230). The commands under test are not run.
 */
import './fixtures/own-home.mjs';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { ask, failing, ROOT, STATE } from './shell-gate-fixture.mjs';

const FILE = `${STATE}/config.json`;
const passes = (said) => said === '';
const refused = (said) => said.includes('blocked this command');
const READ = `cat ${FILE}`;

describe('#294 a target with a variable is judged by the name it gives', () => {
  test('it passes when no value can make it a settings file', async () => {
    const all = [`ls ${STATE}; printf -v n '%03d' 4; cp a "out-$n"`, `v=1.2; cp a "dist-$v"; ${READ}`, `v=1.2; cp a "dist-\${v}.md"; ${READ}`, `${READ}; f=docs/a.md; cp a "$f"`,
      `${READ}; for f in a.md b.md; do cp "$f" "docs/$f"; done`, `S=/tmp/x; D=$S/y; ${READ} > "$D/seen.txt"`, `${READ}; printf -v n 'a%d' 7; echo x > "docs/$n"`];
    assert.deepEqual(await failing(all, (said) => !passes(said)), []);
  });

  test('it is refused when a value is, or can be, a settings file', async () => {
    const all = [`cp a "dist-$v"; ${READ}`, `v=1.2; cp a "dist-$v-$w"; ${READ}`, `v=${FILE}; cp a "$v"; ${READ}`, `v=config; cp a "${STATE}/$v.json"; ${READ}`, `cp a "$v"; ${READ}`, `cp a "$v/config.json"; ${READ}`, `cp config.json "dist-$v"; ${READ}`, `cp a "${STATE}/$v"; ${READ}`,
      `v=$(echo ${FILE}); cp a "$v"`, `v=1; read v < n; cp a "dist-$v"; ${READ}`, `v=1; read v < n; cp a "$v"; ${READ}`, `v=1; v+=x; cp a "$v"; ${READ}`, `v=1; eval "$w"; cp a "$v"; ${READ}`, `v=1; . ./n; cp a "dist-$v"; ${READ}`,
      `v='x ${FILE}'; cp a $v; ${READ}`, `v=${FILE}/x; cp a $v:h; ${READ}`, `typeset -L22 v; v=${FILE}xx; cp a "$v"`, `typeset -L22 v=${FILE}xx; cp a "$v"`, `for v in *; do cp a "$v"; done; ${READ}`, `v=a; IFS=b; cp a $v; ${READ}`,
      `printf -v n '%s' x; cp a "out-$n"; ${READ}`, `printf -v PATH '%d' 4; cp a "out-$v"; ${READ}`, `printf -v n '%03d' "$z"; cp a "out-$n"; ${READ}`, `cd ${STATE}; v=config; cp a "$v.json"`, `read; cp a "x$REPLY"; ${READ}`, `echo v=1; cp a "$v"; ${READ}`, `v=a\`cat n\`; cp a "$v"; ${READ}`,
      `v=\${w:=${STATE}}; cp a "$w/config.json"`, `ln -s ${STATE} dist-1; cp a "dist-$v"`, `w=v; read "$w" < n; v=1; cp a "$v"; ${READ}`, `v=1; bash -c 'cp a "$v"; ${READ}'`];
    assert.deepEqual(await failing(all, (said) => !refused(said)), []);
  });
});

/** Assignments of `v=w` that do not reach the command after them, or not with this value. */
const NOT_REACHING = [(v, w) => `(${v}=${w})`, (v, w) => `${v}=${w} true`, (v, w) => `${v}=${w} | true`, (v, w) => `${v}=${w} &`, (v, w) => `false && ${v}=${w}`, (v, w) => `true || ${v}=${w}`, (v, w) => `if false; then ${v}=${w}; fi`,
  (v, w) => `while false; do ${v}=${w}; done`, (v, w) => `f() { ${v}=${w}; }`, (v, w) => `(for ${v} in ${w}; do true; done)`, (v, w) => `'${v}'=${w}`, (v) => `(printf -v ${v} '%d' 4)`, (v) => `for ${v} in; do true; done`];
const [HEAD, TAIL] = [STATE.slice(0, 4), STATE.slice(4)];
const after = (setup) => (setup.endsWith('&') ? `${setup} ` : `${setup}; `);
describe('#294 an assignment that may not have happened proves nothing', () => {
  test('the variable is also judged empty, wherever the assignment stands', async () => {
    const parts = `${READ}; a=${HEAD}; c=${TAIL}/config.json; `;
    const all = [...NOT_REACHING.flatMap((f) => [`${parts}${after(f('b', 'x'))}cp z "$a$b$c"`, `${parts}${after(f('b', 'x'))}echo 1 > "\${a}\${b}\${c}"`]), `${parts}cp z "$a$b$c"; b=x`, `${parts}b=x cp z "$a$b$c"`, `${parts}cp z "$a$b$c"`,
      `${parts}(b=x); t=$a$b$c; cp z "$t"`, `${READ}; a=${HEAD}; c=${TAIL}; f=config.json; (b=x); cp z "$a$b$c/$f"`, `${READ}; a=${HEAD}; c=${TAIL}/config.json; (a=x); cp z "$a$c"`, `${READ}; a=${HEAD}; c=${TAIL}/config.json; cp z "$a$c"; c=y`];
    assert.deepEqual(await failing(all, (said) => !refused(said)), []);
  });

  test('an empty word is no word: the one before it is the target', async () => {
    const all = [...NOT_REACHING.map((f) => `${after(f('v', 'x'))}cp z ${FILE} $v`), `D=${STATE}; (v=x); cp z $D/config.json $v`, `D=${STATE}; (v=x); (w=y); cp z $D/config.json $v $w`, `(v=x); cp -t $v ${STATE} config.json`];
    assert.deepEqual(await failing(all, (said) => !refused(said)), []);
  });

  test('a folder that a variable names is not taken for another one', async () => {
    const all = [`v=${STATE}; cd "$v"; v=config.json; cp z "./$v"; ${READ}`, `v=${STATE}; cd "$v"; v=.; rm -r "$v"; ${READ}`, `v=${STATE}; cd $v; for v in a config.json; do cp z ./$v; done`, `(x=a); cd $x ${STATE}; v=config; cp z "./$v.json"`,
      `v=config.json; for d in a ${STATE}; do cp z "./$v"; cd "$d"; done`, `g() { cd ${STATE}; }; g; v=config.json; cp z "./$v"`, `d=${STATE}; v=config.json; git -C "$d" checkout "$v"`, `d=${STATE}; v=config.json; tar xf a.tar -C "$d" "$v"`,
      `${READ}; cd "$1"; v=config.json; cp z "./$v"`, `${READ}; cd "$x"; v=config.json; cp z "./$v"`, `${READ}; x=/tmp/y; cd "$x"; v=config.json; cp z "./$v"`];
    assert.deepEqual(await failing(all, (said) => !refused(said)), []);
    assert.deepEqual(await failing(['cp z "$v"', 'v=.; rm -r "$v"', 'v=config.json; cp z "./$v"'].map((c) => `x=scratch; cd "$x"; ${c}; cat ../config.json`), (said) => !refused(said), { cwd: `${ROOT}/${STATE}` }), []);
  });
});

describe('#230 a read inside a double-quoted substitution', () => {
  test('passes when all of the command only reads', async () => {
    const all = [`echo "$(${READ})"`, `echo "level: $(jq -r .enforcement ${FILE})"`, `echo "$(ls ${STATE} | head -3)"; git status`, `[ "$(jq -r .a ${FILE} 2>/dev/null)" = x ] && echo yes`, `echo "$(grep -c a ~/${FILE})"`];
    assert.deepEqual(await failing(all, (said) => !passes(said)), []);
  });

  test('is refused as soon as something in it, or beside it, can write', async () => {
    const all = [`echo "$(cp a ${FILE})"`, `echo "$(echo x > ${FILE})"`, `echo "$(${READ} | tee ${STATE}/overrides.json)"`, `echo "$(rm ${FILE})"`, `echo "$(${READ})" > ${STATE}/overrides.json`, `echo "$(cd ${STATE}; cp a config.json)"`,
      `D=${STATE}; echo "$(cp a "$D/config.json")"`, `echo "$(sed -i s/a/b/ ${FILE})"`, `echo "$(${READ})"; node x.mjs "$(ls ${STATE})"`, `echo "\`echo x > ${FILE}\`"`, `echo "$(python3 -c "open('${FILE}','w')")"`,
      `echo "$(cp a n.md; ${READ})"`, `echo "$(${READ} > n.txt)"`, `echo "$(${READ})" | sh`, `F="$(echo ${FILE})"; cp a "$F"`, `F="$(echo ${FILE})"; echo x > "$F"`, `cp a "$(echo ${FILE})"`, `echo "$(${READ})"; mkdir -p a`, `echo "$(${READ})"; cp a b`, `echo "$(${READ})"; tar cf a.tar b`];
    assert.deepEqual(await failing(all, (said) => !refused(said)), []);
  });
});

test('the answer does not depend on other work in the same command', async () => {
  assert.ok(refused(await ask(`echo "$(${READ})"; rm -rf x`)));
});
