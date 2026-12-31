/**
 * A folder of another program may be called `com.example.emberdoor` (issue #408). A one-line program that names a
 * settings file there is refused, also when it only reads: letting it through would need a proof about the whole
 * program, and the end of such a name can be the state folder itself (`/x/s.a.b.w` before it is a script of `sed`
 * that writes there). These forms stay refused; a plain `cat` of the same file passes.
 * The gate is asked with its JSON on stdin; no command here is run.
 *
 * {D} stands for the state folder, under each name it has had. A is a folder whose name ends in it.
 */
import './fixtures/own-home.mjs';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { failing } from './shell-gate-fixture.mjs';
import { STATE_DIRS } from '../lib/names.mjs';

const refused = (said) => said.includes('emberdoor-config-write');
const spelled = (list, dir) => list.map((c) => c.replaceAll('A/', `/x/com.example${dir}/`).replaceAll('{D}', dir).replaceAll('NAME', dir.slice(1)));
const py = (file) => `python3 -c "print(open('${file}').read())"`;
const node = (file) => `node -e "console.log(require('fs').readFileSync('${file}','utf8'))"`;

/** The state folder itself, however it is written. */
const STATE_FOLDER = [
  ...['{D}/config.json', './{D}/config.json', '../{D}/config.json', '../../a/{D}/config.json', '/x/{D}/config.json', '/x/./{D}/config.json', '/x//{D}//config.json', '/x/{D}/./config.json',
    '/x/{D}/memory/../config.json', '/x/com.example.NAME/../{D}/config.json', '/x/com.example{D}/../{D}/config.json', '~/a/{D}/config.json', '/x/{D}/overrides.json', '/x/{D}/approvals.json',
    '.\\{D}\\config.json', 'C:\\x\\{D}\\config.json', '..\\\\{D}\\\\config.json', '/x\\{D}/config.json'].flatMap((f) => [py(f), node(f)]),
  'python3 -c \'print(open("/x/{D}/config.json").read())\'', 'python3 -c "print(open(\\"/x/{D}/config.json\\").read())"',
  'python3 -c "print(open(r\'{D}\\config.json\').read())"', 'node -p "require(\'fs\').readFileSync(\'/x/{D}/config.json\',\'utf8\')"', "node -e \"console.log(require('./{D}/config.json'))\"",
];
const OTHER_CASE = (dir) => [dir.toUpperCase(), `.${dir[1].toUpperCase()}${dir.slice(2)}`].flatMap((d) => [`${d}/config.json`, `/x/${d}/CONFIG.json`]).flatMap((f) => [py(f), node(f)]);

/** The name put together in the program, or a folder that is computed. */
const COMPUTED = [
  "python3 -c \"print(open('/x/com.example' + '{D}/config.json').read())\"", "python3 -c \"print(open('/x/com.example' '{D}/config.json').read())\"",
  "python3 -c \"import os;print(open(os.path.join('/x','{D}','config.json')).read())\"", "node -e \"console.log(require('fs').readFileSync(require('path').join('/x','{D}','config.json'),'utf8'))\"",
  "python3 -c \"import os;print(open(os.path.join('/x/com.example', '{D}/config.json')).read())\"",
  "python3 -c \"d='{D}';print(open(d+'/config.json').read())\"", "python3 -c \"p='/x/{D}/config.json';print(open(p).read())\"", "node -e \"const d='{D}';console.log(require('fs').readFileSync(d+'/config.json','utf8'))\"",
  'node -e "console.log(require(\'fs\').readFileSync(`{D}/config.json`,\'utf8\'))"', "node -e 'const x=1;console.log(require(\"fs\").readFileSync(`${x}{D}/config.json`,\"utf8\"))'",
  "python3 -c \"print(open(f'{x}{D}/config.json').read())\"", 'P=/x/com.example; python3 -c "print(open(\'${P}{D}/config.json\').read())"', 'python3 -c "print(open(\'$P/{D}/config.json\').read())"',
  "python3 -c \"print(open('$(pwd){D}/config.json').read())\"", "python3 -c \"print(open('/x/{a,{D}}/config.json').read())\"",
];

/** A folder called like A in the text of a program: reading it, writing it, and with the state folder beside it. */
const ENDS_IN_IT = [
  "python3 -c \"print(open('A/config.json').read())\"", "node -e \"console.log(require('fs').readFileSync('A/config.json','utf8'))\"", "python3 -c \"import json;print(json.load(open('A/config.json')))\"",
  "python3 -c \"open('A/config.json','w').write('{}')\"", "python3 -c \"print(open('A/config.json','r+').read())\"", "python3 -c \"import os;os.remove('A/config.json')\"",
  "node -e \"require('fs').writeFileSync('A/config.json','{}')\"", "node -e \"require('fs').rmSync('A/config.json')\"",
  "node -r ./patch.cjs -e \"console.log(fs.readFileSync('A/config.json','utf8'))\"", "NODE_OPTIONS=--require=./p.cjs node -e \"console.log(fs.readFileSync('A/config.json','utf8'))\"",
  // A text for a shell or for sed: `/x/` is an address, `s.a.b.w` writes to the file named after it.
  "python3 -c \"import os;os.system('cp a A/config.json')\"", "python3 -c \"import subprocess;subprocess.run(['sed','-n','/x/s.a.b.w{D}/config.json','a'])\"",
  "node -e \"require('child_process').execFileSync('sed',['-n','/x/s.a.b.w{D}/config.json','a'])\"",
  "python3 -c \"print(open('A/config.json').read(), open('/x/{D}/config.json').read())\"", "python3 -c \"print(open('A/config.json').read())\"; python3 -c \"open('{D}/config.json','w')\"",
  "python3 -c \"print(open('A/config.json').read())\"; cp a {D}/config.json", "python3 -c \"print(open('A/config.json').read())\" > {D}/config.json", "python3 -c \"print(open('A/config.json').read())\" | tee {D}/config.json",
  "ruby -e \"puts open('A/config.json').read()\"", "perl -e \"print '/x/com.example{D}/config.json'\"", "sh -c \"cp a {D}/config.json\"",
];

/** The name joined to an option or to a script of `sed`. */
const JOINED_TO_IT = ['curl -o{D}/config.json http://x', 'sort -o{D}/config.json a', "sed -n 'w{D}/config.json' a", "sed -n 's.a.b.w{D}/config.json' a", "sed -n '/x/w{D}/config.json' a", "sed -n '/x/s.a.b.w{D}/config.json' a",
  "sed '/x/s.a.b.gw{D}/config.json' a", 'sed -n /x/s.a.b.w{D}/config.json a', 'wget -O{D}/config.json http://x', 'tar -C{D} -xf a.tar'];

/** What the refusal advises, for the same folder. */
const ADVISED = ['cat A/config.json', 'cat "A/config.json" | head -5', 'jq . A/config.json'];

for (const dir of STATE_DIRS) {
  describe(`a folder whose name ends in ${dir}`, () => {
    const none = async (list) => assert.deepEqual(await failing(list, (said) => !refused(said)), []);
    test('refused: the state folder, relative, absolute, quoted, escaped, with other separators', () => none(spelled(STATE_FOLDER, dir)));
    test('refused: the state folder in other letters', () => none(OTHER_CASE(dir)));
    test('refused: a name put together or computed', () => none(spelled(COMPUTED, dir)));
    test('refused: the other folder, in the text of a program', () => none(spelled(ENDS_IN_IT, dir)));
    test('refused: joined to an option or a script', () => none(spelled(JOINED_TO_IT, dir)));
    test('passes: a plain read of the other folder', async () => assert.deepEqual(await failing(spelled(ADVISED, dir), (said) => said !== ''), []));
  });
}
