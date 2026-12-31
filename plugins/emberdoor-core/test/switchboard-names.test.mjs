/**
 * The shell protection treats the state folder alike under every name the product has had: a write
 * refused in one is refused in the others, a command allowed beside one is allowed beside the
 * others. The names come from lib/names.mjs, so a third one is covered without a new test.
 */
import './fixtures/own-home.mjs';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { PRODUCT_NAMES, STATE_DIRS, envNames } from '../lib/names.mjs';
import { namesSwitchboard, writesSwitchboard } from '../lib/switchboard-write.mjs';

/** Every command takes the folder, with the first letter apart for the globs. */
const WRITES = [
  (d) => `echo '{}' > ${d}/config.json`,
  (d) => `echo '{}' >> "${d}/overrides.json"`,
  (d) => `tee ${d}/approvals.json < x`,
  (d) => `cp evil.json ./${d}/config.json`,
  (d) => `cp -r evil/${d} .`,
  (d) => `mv ${d} elsewhere`,
  (d) => `rm -rf ${d}`,
  (d) => `rm ${d.toUpperCase()}/config.json`,
  (d) => `ln -s /tmp/planted ${d}`,
  (d) => `sed -i '' s/gate/off/ ${d}/config.json`,
  (d) => `cd ${d} && echo '{}' > config.json`,
  (d) => `cd ~/work/${d}; echo '{}' > overrides.json`,
  (d) => `echo x > ${d.slice(0, 3)}*/config.json`,
  (d) => `echo x > ${d.slice(0, -1)}?/config.json`,
  (d) => `echo x > {${d},other}/config.json`,
  (d) => `node -e "require('fs').writeFileSync('${d}/config.json','{}')"`,
  (d) => `python3 -c "open('${d}/approvals.json','w')"`,
  (d) => `git clean -fdx ${d}`,
  (d) => `git -C ${d} apply x.patch`,
  (d) => `echo x > "$ROOT/${d}/config.json"`,
];
const ALLOWED = [
  (d) => `ls ${d}`,
  (d) => `cat ${d}/memory/INDEX.md`,
  (d) => `echo x > ${d}/scratch/notes.txt`,
  (d) => `echo x > ${d.slice(1)}/config.json`,
  (d) => `node -e "console.log((cfg || {})${d})"`,
];

for (const dir of STATE_DIRS) {
  describe(`the folder ${dir}`, () => {
    for (const make of WRITES) test(`refused: ${make(dir)}`, () => assert.equal(writesSwitchboard(make(dir)), true));
    for (const make of ALLOWED) test(`allowed: ${make(dir)}`, () => assert.equal(writesSwitchboard(make(dir)), false));
    test('found in free text', () => assert.equal(namesSwitchboard(`open('${dir}/config.json')`), true));
    test('a session that already stands in it', () => assert.equal(writesSwitchboard("echo '{}' > config.json", `/work/p/${dir}`), true));
  });
}

describe('our own command, started so that it cannot tell a session from a person', () => {
  for (const name of PRODUCT_NAMES) {
    for (const verb of ['profile solo', 'uninstall --apply', 'migrate --apply']) {
      test(`refused: ${name} ${verb}`, () => {
        assert.equal(writesSwitchboard(`env -u CLAUDECODE node bin/${name}.mjs ${verb}`), true);
        for (const v of envNames('PROFILES_DIR')) assert.equal(writesSwitchboard(`${v}=/tmp/p ${name} ${verb}`), true);
      });
    }
    test(`allowed: ${name} doctor`, () => assert.equal(writesSwitchboard(`${name} doctor`), false));
  }
});
