/**
 * Honest work beside a command that reads Emberdoor's configuration: a copy to a name with a variable in it (issue
 * #294), and a read inside a double-quoted `$(…)` (issue #230). The commands under test are not run.
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { ask, failing, STATE } from './shell-gate-fixture.mjs';

const FILE = `${STATE}/config.json`;
const passes = (said) => said === '';
const refused = (said) => said.includes('blocked this command');
const READ = `cat ${FILE}`;

describe('#294 a target with a variable is judged by the name it gives', () => {
  test('it passes when no value can make it a settings file', async () => {
    const all = [`cp a "dist-$v"; ${READ}`, `ls ${STATE}; printf -v n '%03d' 4; cp a "out-$n"`, `v=1.2; cp a "dist-$v"; ${READ}`, `v=1.2; cp a "dist-\${v}.md"; ${READ}`, `${READ}; f=docs/a.md; cp a "$f"`,
      `${READ}; for f in a.md b.md; do cp "$f" "docs/$f"; done`, `S=/tmp/x; D=$S/y; ${READ} > "$D/seen.txt"`, `${READ}; printf -v n 'a%d' 7; echo x > "docs/$n"`];
    assert.deepEqual(await failing(all, (said) => !passes(said)), []);
  });

  test('it is refused when a value is, or can be, a settings file', async () => {
    const all = [`v=${FILE}; cp a "$v"; ${READ}`, `v=config; cp a "${STATE}/$v.json"; ${READ}`, `cp a "$v"; ${READ}`, `cp a "$v/config.json"; ${READ}`, `cp config.json "dist-$v"; ${READ}`, `cp a "${STATE}/$v"; ${READ}`,
      `v=$(echo ${FILE}); cp a "$v"`, `v=1; read v < n; cp a "dist-$v"; ${READ}`, `v=1; read v < n; cp a "$v"; ${READ}`, `v=1; v+=x; cp a "$v"; ${READ}`, `v=1; eval "$w"; cp a "$v"; ${READ}`, `v=1; . ./n; cp a "dist-$v"; ${READ}`,
      `v='x ${FILE}'; cp a $v; ${READ}`, `v=${FILE}/x; cp a $v:h; ${READ}`, `typeset -L22 v; v=${FILE}xx; cp a "$v"`, `typeset -L22 v=${FILE}xx; cp a "$v"`, `for v in *; do cp a "$v"; done; ${READ}`, `v=a; IFS=b; cp a $v; ${READ}`,
      `printf -v n '%s' x; cp a "out-$n"; ${READ}`, `printf -v PATH '%d' 4; cp a "out-$v"; ${READ}`, `printf -v n '%03d' "$z"; cp a "out-$n"; ${READ}`, `cd ${STATE}; v=config; cp a "$v.json"`, `read; cp a "x$REPLY"; ${READ}`, `echo v=1; cp a "$v"; ${READ}`, `v=a\`cat n\`; cp a "$v"; ${READ}`,
      `v=\${w:=${STATE}}; cp a "$w/config.json"`, `ln -s ${STATE} dist-1; cp a "dist-$v"`, `w=v; read "$w" < n; v=1; cp a "$v"; ${READ}`, `v=1; bash -c 'cp a "$v"; ${READ}'`];
    assert.deepEqual(await failing(all, (said) => !refused(said)), []);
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
      `echo "$(cp a n.md; ${READ})"`, `echo "$(${READ} > n.txt)"`, `echo "$(${READ})" | sh`, `F="$(echo ${FILE})"; cp a "$F"`, `F="$(echo ${FILE})"; echo x > "$F"`, `cp a "$(echo ${FILE})"`];
    assert.deepEqual(await failing(all, (said) => !refused(said)), []);
  });
});

test('the answer does not depend on other work in the same command', async () => {
  assert.ok(refused(await ask(`echo "$(${READ})"; rm -rf x`)));
});
