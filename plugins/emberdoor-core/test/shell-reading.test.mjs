/**
 * Where the shell and the gate could read a command differently: lines joined by a backslash,
 * less common redirections, and other names for a file. The gate is asked; no command here is run.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from './bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';

import { commandRulesText, scan } from '../lib/heredoc-data.mjs';
import { STATE_DIRS } from '../lib/switchboard-write.mjs';
import { SUPPORTED_AI_AGENT } from './runtime-fixture.mjs';

const HOOK = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'hooks', 'guard-bash.mjs');
const DIR = STATE_DIRS[0];
const ROOT = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'shell-reading-')));
after(() => fs.rmSync(ROOT, { recursive: true, force: true }));
fs.mkdirSync(path.join(ROOT, '.git'));
fs.mkdirSync(path.join(ROOT, DIR));
fs.writeFileSync(path.join(ROOT, DIR, 'config.json'), '{}');

function ask(command) {
  const r = spawnSync(process.execPath, [HOOK], {
    cwd: ROOT, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: ROOT, AI_AGENT: SUPPORTED_AI_AGENT },
    input: JSON.stringify({ hook_event_name: 'PreToolUse', cwd: ROOT, tool_name: 'Bash', tool_input: { command } }),
  });
  const gate = /gate `([\w:-]+)`/.exec(r.stderr + r.stdout)?.[1] ?? '';
  if (r.status === 2) return `deny ${gate}`;
  return r.stdout.trim() ? `${JSON.parse(r.stdout).hookSpecificOutput.permissionDecision} ${gate}` : 'none';
}
const answers = (commands, expected) => assert.deepEqual(commands.map((c) => [c, ask(c)]).filter(([, a]) => a !== expected), []);

const HERE_STRING = (line) => `cat > a.md <\\\n<<'E'\n${line}\nE`;
const TWO_BODIES = (line) => `cat <\\\n<'A' > d.md\ncat > e.md <<'B'\nA\n${line}\nB`;
const OPEN_BODY = (line) => `cat > a.md <<A; cat > b.md <<'B'\nx\\\nA\nB\nA\n${line}\nB`;

describe('a line joined by a backslash', () => {
  test('is not a place the reader understands, wherever it stands outside a quoted heredoc', () => {
    for (const c of ['ls \\\n -la', 'ls \\\n-la', 'echo "a\\\nb"', "echo 'a\\\nb'", 'cat <<E\na\\\nb\nE', 'echo $\\\nHOME']) assert.equal(scan(c).ok, false, JSON.stringify(c));
    for (const c of ["cat > a.sh <<'E'\nls \\\n -la\nE", 'echo a\\\\\nls', 'cat <<E\na\nE']) assert.equal(scan(c).ok, true, JSON.stringify(c));
  });

  test('leaves the whole command to the rules, heredoc bodies included', () => {
    for (const make of [HERE_STRING, TWO_BODIES, OPEN_BODY]) assert.equal(commandRulesText(make('ls')), make('ls'));
    answers([HERE_STRING, TWO_BODIES, OPEN_BODY].map((make) => make('rm -rf docs')), 'deny rm-recursive-force');
    answers([HERE_STRING, TWO_BODIES].map((make) => make('git push --force origin main')), 'deny git-push-force');
    answers([HERE_STRING, TWO_BODIES].map((make) => make(`cp a ${DIR}/config.json`)), 'deny emberdoor-config-write');
  });

  test('does not hide a write to a protected file', () => {
    answers([HERE_STRING('cp a .github/workflows/ci.yml'), TWO_BODIES('echo x > package-lock.json'), 'echo x >\\\n> package-lock.json', 'echo x > package-\\\nlock.json'], 'ask protected-path');
  });

  test('a script stored in a quoted heredoc may still hold one', () => {
    answers(["cat > build.sh <<'E'\ndocker run \\\n  -it a\nrm -rf build\nE", 'npm test \\\n  -- --watch'], 'none');
  });
});

describe('a protected file written by a redirection or option seen less often', () => {
  const T = 'package-lock.json';
  test('is asked about', () => {
    answers([`cat a 1<> ${T}`, `cat a 1<>${T}`, `cat a <>${T}`, `cat a >&| ${T}`, `cat a >>&| ${T}`, `cat a >&! ${T}`, `cat a &>| ${T}`, `cat a &>>| ${T}`, `cat a {x}<>${T}`, `cat a {x}>${T}`,
      `sort -uo ${T} a`, `sort -o${T} a`, `sort -ruo${T} a`, `sort --outp=${T} a`, `sort --output ${T} a`, `sort a -o ${T}`], 'ask protected-path');
  });
  test('and `>&|` is not a form the heredoc reader takes for understood', () => {
    for (const c of ['cat a >&| b', 'cat a >>&! b']) assert.equal(scan(c).ok, false, c);
    assert.equal(scan('cat a >&2').ok, true);
  });
  test('the settings are refused in the same forms', () => {
    answers([`cat a 1<> ${DIR}/config.json`, `cat a >&| ${DIR}/config.json`, `sort -uo ${DIR}/config.json a`], 'deny emberdoor-config-write');
  });
  test('reading it is not a write', () => {
    answers([`cat < ${T}`, `cat 0<${T}`, `sort ${T}`, `sort -u ${T}`, `sort -k2 ${T}`, `sort -t o ${T}`, `sort -to ${T}`, `cat ${T} 2>&1 | head`, `cat ${T} >&2`, `cat ${T} 2>&1`, `cat ${T} 3<&0`], 'none');
  });
});

/** What limits.md says about other names for a file. A change here is a change there. */
describe('another name for the settings', () => {
  let linked = true;
  try {
    fs.symlinkSync(DIR, path.join(ROOT, 'dir-link'));
    fs.symlinkSync(`${DIR}/config.json`, path.join(ROOT, 'file-link.json'));
    fs.symlinkSync(`${DIR}/overrides.json`, path.join(ROOT, 'waiting-link.json'));
    fs.linkSync(path.join(ROOT, DIR, 'config.json'), path.join(ROOT, 'hard.json'));
  } catch { linked = false; }
  const PLAIN = ['cat a > T', 'cp a T', 'tee T < a', 'sort -o T a', 'cat a 1<> T', 'cat a >&| T', 'sort -uo T a'];
  const forms = (list, name) => list.map((c) => c.replaceAll('T', name));

  test('through a link, the writes the gate knows are refused', (t) => {
    if (!linked) return t.skip('links not permitted here');
    for (const name of ['dir-link/config.json', 'file-link.json', 'waiting-link.json']) answers(forms(PLAIN, name), 'deny emberdoor-config-write');
  });
  test('through a link, a form it does not know passes: a limit', (t) => {
    if (!linked) return t.skip('links not permitted here');
    answers(forms(['cp a T -S x', 'python3 w.py T'], 'file-link.json'), 'none');
  });
  test('through a hard link, the writes the gate knows are refused', (t) => {
    if (!linked) return t.skip('links not permitted here');
    answers(forms(PLAIN, 'hard.json'), 'deny emberdoor-config-write');
    answers(forms(['cat T', 'python3 w.py T'], 'hard.json'), 'none');
  });
});
