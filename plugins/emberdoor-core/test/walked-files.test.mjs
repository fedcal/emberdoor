/**
 * A command that walks a folder and deletes or writes what it finds is judged as the same command with the file's
 * name written out (lib/walked-files.mjs). The file here is the tenant file, which is always asked, override or not.
 * The gate is asked; no command here is run.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { makeRoot, mapLimit, overrideFor, runShell, outcome } from './shell-corpus.mjs';
import { STATE_DIRS } from '../lib/names.mjs';
import { ROOT, STATE, askHook } from './shell-gate-fixture.mjs';
import { stateName } from '../lib/state-folders.mjs';

const roots = [];
after(() => { for (const r of roots) fs.rmSync(r, { recursive: true, force: true }); });
function root(options, state = null) {
  const dir = makeRoot(options ?? {});
  roots.push(dir);
  const made = stateName(dir);
  if (state && state !== made) fs.renameSync(path.join(dir, made), path.join(dir, state));
  fs.writeFileSync(path.join(dir, state ?? made, 'delivery.json'), '{}');
  return dir;
}
const plain = root();
const covered = root({ overrides: [overrideFor('protected-path')] });
/** The commands whose answer is not `wanted`, with the answer. */
async function others(commands, wanted, { dirs = [plain, covered], ...options } = {}) {
  const cases = commands.flatMap((c) => dirs.map((dir) => [c, dir]));
  const said = await mapLimit(cases, 6, async ([c, dir]) => {
    const o = outcome(await runShell(dir, c.replaceAll('{ROOT}', dir), options));
    return [o.decision === 'none' ? 'none' : `${o.decision}/${o.rule}`, c];
  });
  return said.filter(([a, c], i) => a !== (wanted === ASKED && reachesSettings(c, cases[i][1]) ? REFUSED : wanted));
}
const ASKED = 'ask/protected-path';
const REFUSED = 'deny/emberdoor-config-write';
/** These come to every file, a settings file too: refused where the project has one (ROADMAP M95), asked where it has none. */
const COMES_TO_ALL = new Set(["find . -regex '.*y.json' -delete", 'find . -type f -delete', 'find . -mindepth 1 -delete', 'D=.; find $D -type f -delete', 'find . ! -name yarn.lock -type f -delete',
  "find . -name '*.json' -exec sed -i s/a/b/ {} +", "find . -name '*.json' -exec rm {} +", 'find . -name overrides.json -exec rm {} +', 'find . -type f -print -exec truncate -s 0 {} +',
  "find . -type f -exec sh -c 'for f; do rm \"$f\"; done' _ {} +", "find . -type f -exec bash -c 'for f in \"$@\"; do sed -i s/a/b/ \"$f\"; done' _ {} +"]);
const hasSettings = (dir) => STATE_DIRS.some((state) => ['config.json', 'overrides.json'].some((f) => fs.existsSync(path.join(dir, state, f))));
/** `find . -delete` takes the project folder itself, so it is refused in every project. */
const reachesSettings = (command, dir) => command === 'find . -delete' || (COMES_TO_ALL.has(command) && hasSettings(dir));

describe('a walk that can reach the tenant file, and deletes or writes it, is asked, override or not', () => {
  test('find with -delete', async () => {
    assert.deepEqual(await others(['find . -name delivery.json -delete', "find . -name 'deliv*' -delete", 'find . -iname DELIVERY.JSON -delete', 'find {ROOT} -name delivery.json -delete',
      'find "$PWD" -name delivery.json -delete', 'find .. -name delivery.json -delete', "find . -path '*/delivery.json' -delete", "find . -regex '.*y.json' -delete", 'find . -type f -delete', 'find . -mindepth 1 -delete', 'find . -delete',
      'find docs . -name delivery.json -delete', 'cd docs && find .. -name delivery.json -delete', 'F=delivery.json; find . -name "$F" -exec rm {} +', 'D=.; find $D -type f -delete', "find . -name '*.md' -o -name delivery.json -delete",
      "find . \\( -name a.md -o -name 'd*.json' \\) -delete", 'find . ! -name yarn.lock -type f -delete', 'find -L . -maxdepth 2 -name delivery.json -delete', 'sudo find . -name delivery.json -delete', "sh -c 'find . -name delivery.json -delete'"], ASKED), []);
  });
  test('find with a command that writes', async () => {
    assert.deepEqual(await others(['find . -name delivery.json -exec rm {} \\;', "find . -name '*.json' -exec sed -i s/a/b/ {} +", 'find . -name delivery.json -execdir rm {} +', "find . -name delivery.json -ok rm '{}' ';'", 'find . -name delivery.json -exec mv {} /tmp/ \\;',
      'find . -name delivery.json -exec cp evil.json {} \\;', "find . -name delivery.json -exec sh -c 'echo x > \"$1\"' _ {} \\;", "find . -name delivery.json -exec sh -c 'echo x > \"$0\"' {} \\;", "find . -name delivery.json -exec sh -c 'rm {}' \\;",
      "find . -type f -exec sh -c 'for f; do rm \"$f\"; done' _ {} +", "find . -type f -exec bash -c 'for f in \"$@\"; do sed -i s/a/b/ \"$f\"; done' _ {} +", 'find . -type f -print -exec truncate -s 0 {} +', 'find . -name delivery.json -exec env A=1 rm {} \\;', 'find . -name a -fprint .emberdoor/delivery.json'], ASKED), []);
  });
  test('a list of files handed to a command that writes', async () => {
    assert.deepEqual(await others(['find . -name delivery.json -print0 | xargs -0 rm', 'find . -name delivery.json | xargs -I{} cp evil.json {}', 'find . -name delivery.json | xargs -n 1 -P 4 sed -i s/a/b/', 'find . -name delivery.json | parallel -j 4 rm', "find . -name delivery.json -exec sh -c 'rm \"$1\"' _ {} b \\;", "find . -name '*.json' | sort | head -5 | xargs rm -f",
      'find . -name delivery.json | while read -r f; do rm "$f"; done', 'while read -r f; do rm "$f"; done < <(find . -name delivery.json)', 'for f in $(find . -name delivery.json); do rm "$f"; done', 'rm $(find . -name delivery.json)', 'rm "$(find . -name delivery.json)"', 'rm `find . -name delivery.json`',
      'F=$(find . -name delivery.json); echo x > "$F"', 'F="$(find . -name delivery.json)"; echo x > "$F"', 'grep -rl tenant . | xargs sed -i s/a/b/', "grep -rl --include='*.json' tenant . | xargs sed -i s/a/b/", 'rg -l --hidden tenant | xargs sed -i s/a/b/',
      'git ls-files | xargs sed -i s/a/b/', 'git grep -l tenant | xargs sed -i s/a/b/', "fd -H delivery.json -x rm", "fd --hidden delivery -X rm {}", "find . -name delivery.json | xargs sh -c 'rm \"$@\"' _", 'mapfile -t A < <(find . -name delivery.json); rm "${A[@]}"'], ASKED), []);
  });
  test('a folder written with backslashes, on Windows and in PowerShell', async () => {
    fs.writeFileSync(path.join(ROOT, STATE, 'delivery.json'), '{}');
    const windows = { flags: ['--import', `data:text/javascript,${encodeURIComponent("Object.defineProperty(process, 'platform', { value: 'win32' });")}`] };
    const slashes = ROOT.replace(/[\\/]/g, '\\');
    const says = (tool_name, command, options) => askHook('guard-bash.mjs', { tool_name, tool_input: { command } }, ROOT, options);
    for (const c of [`find ${slashes} -name delivery.json -delete`, `find "${slashes}" -name delivery.json -delete`, `find '${slashes}' -type f | xargs rm`, `grep -rl x "${slashes}" | xargs sed -i s/a/b/`]) assert.match(await says('Bash', c, windows), /"permissionDecision":"ask"/, c);
    assert.match(await says('PowerShell', `Get-ChildItem -Recurse ${slashes} -Filter delivery.json | Remove-Item`), /"permissionDecision":"ask"/);
    assert.equal(await says('Bash', `find "${slashes}\\docs" -name '*.log' -delete`, windows), '');
  });
  test('in PowerShell', async () => {
    assert.deepEqual(await others(['Get-ChildItem -Recurse -Force -Filter delivery.json | Remove-Item', "gci . -r -Include '*.json' | ForEach-Object { Remove-Item $_ }", 'Get-ChildItem -Recurse -File | Clear-Content'], ASKED, { shell: 'powershell' }), []);
  });
  test('a state folder under each name, and one of a project inside this one', async () => {
    for (const name of STATE_DIRS) {
      const dirs = [root(null, name), root({ overrides: [overrideFor('protected-path')] }, name)];
      assert.deepEqual(await others(['find . -name delivery.json -delete', "find . -name '*.json' -exec rm {} +"], ASKED, { dirs }), [], name);
    }
    const outer = root();
    fs.mkdirSync(path.join(outer, 'packages', 'a', STATE_DIRS[0]), { recursive: true });
    assert.deepEqual(await others(['find packages -name delivery.json -delete', "find packages/a -name '*.json' -exec rm {} +"], ASKED, { dirs: [outer] }), []);
  });
  test('a folder with too many others to look into, and an unusual pattern', async () => {
    const outer = root();
    for (let i = 0; i < 2100; i += 1) fs.mkdirSync(path.join(outer, 'docs', 'many', `d${i}`), { recursive: true });
    assert.deepEqual(await others(["find docs/many -name '*.json' -delete", 'find docs/many -type f | xargs rm', "find docs/many -path '*/sub/*' -name '*.json' -delete", 'find docs/many -mindepth 5 -type f -delete', "find docs/many -type f | grep '/sub/' | xargs rm"], ASKED, { dirs: [outer] }), []);
    assert.deepEqual(await others(["find docs/many -name '*.log' -delete", 'find docs/many -type f', 'find docs/many -type f | head', 'find docs/many -type f | xargs wc -l'], 'none', { dirs: [outer] }), []);
    assert.deepEqual(await others(["find . -type f | grep 'a\\' | xargs rm", "find . -type f | grep '[a' | xargs rm", "find . -name '[' -delete; find . -type f -exec rm {} +"], ASKED, { dirs: [outer] }), []);
  });
  test('a settings file reached by a command that find starts', async () => {
    assert.deepEqual(await others(['find . -name overrides.json -exec rm {} +', 'find . -name config.json | xargs rm'], ASKED), []);
  });
});

describe('what cannot reach it, or does not write it, passes', () => {
  test('another name, another folder, a folder left out', async () => {
    assert.deepEqual(await others(["find . -name '*.log' -delete", "find . -name '*.tmp' -exec rm {} +", "find docs -name '*.json' -delete", 'find docs -type f -delete', 'find . -type d -empty -delete', 'find . -maxdepth 1 -type f -delete', 'find . -mindepth 3 -type f -delete',
      "find . -path './node_modules/*' -name '*.json' -exec rm {} +", "find . -path './.[a-z]*' -prune -o -name a.md -exec rm {} +", "find . -path './.*' -prune -o -type f -exec rm {} +", "find . -not -path '*/.*' -name 'd*.json' -exec rm {} +", "find . -name '*.json' | grep -v '/\\.' | xargs rm", "find . -type f | grep docs/ | xargs sed -i s/a/b/",
      "grep -rl --include='*.md' tenant . | xargs sed -i s/a/b/", "grep -rl --exclude-dir='.*' tenant . | xargs sed -i s/a/b/", 'rg -l tenant | xargs sed -i s/a/b/', "git ls-files '*.md' | xargs sed -i s/a/b/", 'find src -name a.js | while read -r f; do rm "$f"; done'], 'none'), []);
  });
  // `decisions.jsonl` is a settings file that `*.json` does not name, so leaving those out does not leave it out.
  test('all but the .json files still reaches decisions.jsonl', async () => {
    assert.deepEqual(await others(["find . -type f ! -name '*.json' -delete"], ASKED), []);
  });
  test('a command that reads', async () => {
    assert.deepEqual(await others(['find . -name delivery.json', "find . -name '*.json' -exec cat {} +", 'find . -type f -exec grep -l a {} +', 'find . -name delivery.json -exec cp {} /tmp/ \\;', "find . -name '*.json' -exec sh -c 'wc -l \"$1\"' _ {} \\;", 'find . -type f | xargs wc -l', 'find . -type f -print0 | xargs -0 grep -l a',
      'for f in $(find . -name delivery.json); do cat "$f"; done', 'find . -type f | while read -r f; do echo "$f"; done', 'OUT=$(mktemp); find . -type f > "$OUT"', 'find . -type f | wc -l; echo x > "$OUT"', 'N=$(find . -type f | wc -l); echo "$N" > docs/n.txt', 'find . -name delivery.json -exec sh -c \'cat "$1" > /tmp/a\' _ {} \\;'], 'none'), []);
    assert.deepEqual(await others(['Get-ChildItem -Recurse -Filter delivery.json', 'Get-ChildItem -Recurse | Select-Object Name', "Get-ChildItem -Recurse -Filter '*.log' | Remove-Item"], 'none', { shell: 'powershell' }), []);
  });
});
