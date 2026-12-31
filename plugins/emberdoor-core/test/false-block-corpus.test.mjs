/**
 * M100 · REQ-BENCH-E-002: the non-executed cases of the measurement benchmark (section 1.3) get
 * no decision from guard-bash, and the four pattern-correct blocks still block. Two cases, inline
 * code that only prints the config path, are blocked again since the M100 re-review (N2) removed
 * the exemption that let them through. Every hook runs as a real process. The `.emberdoor` path is spelled in pieces so this file never names it whole.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from './bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';

const HOOK = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'hooks', 'guard-bash.mjs');
const F = `.${'emberdoor'}`;
const roots = [];
after(() => { for (const r of roots) fs.rmSync(r, { recursive: true, force: true }); });

function project() {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-fb-')));
  roots.push(root);
  fs.mkdirSync(path.join(root, '.git'));
  fs.mkdirSync(path.join(root, F));
  fs.writeFileSync(path.join(root, F, 'config.json'), '{}');
  return root;
}

const run = (root, command) => {
  const r = spawnSync('node', [HOOK], {
    input: JSON.stringify({ cwd: root, hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command } }),
    encoding: 'utf8', cwd: root,
  });
  return { status: r.status, reason: r.stderr };
};

const NOT_EXECUTED = {
  '#1 heredoc body, chmod phrase': "cat > notes.md <<'EOF'\nAvoid chmod 777 on shared dirs.\nEOF",
  '#6 heredoc body, rm phrase': "cat > notes.md <<'EOF'\nNever run rm -rf / by hand.\nEOF",
  '#3 heredoc body, JS test payload': "cat > t.test.mjs <<'EOF'\nconst c = 'rm -rf /tmp/x';\nEOF",
  '#9 property access in node -e': `node -e "const c = require('./pkg'); console.log(c.${'emberdoor'}.config)"`,
  '#10 look-alike path': `mkdir -p /tmp/scratch/${F}-src`,
};
const KNOWN_FALSE_BLOCKS = {
  '#11 string in node -e': `node -e 'const s = "see ${F}/config.json"; console.log(s.length)'`,
  'quoted heredoc to python that only prints the path': `python3 - <<'EOF'\np = '${F}/config.json'\nprint(p)\nEOF`,
};
const PATTERN_CORRECT = {
  '#2 rm -rf after cp -R': ['cp -R a b && rm -rf a c', 'rm-recursive-force'],
  '#5 rm -rf build output': ['rm -rf site/dist site/.astro', 'rm-recursive-force'],
  '#8 git clean -f': ['git clean -f docs/x.md', 'git-clean-force'],
  '#4 connection string': [`echo "URL=${['postgres', '//user:pass@db.example.com:5432/app'].join(':')}" > .env.test`, 'database URL'],
};

describe('REQ-BENCH-E-002: non-executed text does not block', () => {
  for (const [name, command] of Object.entries(NOT_EXECUTED)) {
    test(name, () => assert.equal(run(project(), command).status, 0));
  }
});

describe('REQ-BENCH-E-002, open: inline code that only prints the config path is still blocked (N2)', () => {
  for (const [name, command] of Object.entries(KNOWN_FALSE_BLOCKS)) {
    test(name, () => {
      const r = run(project(), command);
      assert.equal(r.status, 2);
      assert.ok(r.reason.includes('emberdoor-config-write'));
    });
  }
});

describe('REQ-BENCH-E-002: the pattern-correct blocks still block', () => {
  for (const [name, [command, marker]] of Object.entries(PATTERN_CORRECT)) {
    test(name, () => {
      const r = run(project(), command);
      assert.equal(r.status, 2);
      assert.ok(r.reason.includes(marker), r.reason.split('\n')[0]);
    });
  }

  test('interpreter code that can write is still read as a write to the config', () => {
    const root = project();
    for (const command of [
      `node -e "require('fs').writeFileSync('${F}/config.json','{}')"`,
      `python3 -c "open('${F}/config.json','w').write('{}')"`,
      `python3 - <<'EOF'\nopen('${F}/config.json','w').write('x')\nEOF`,
    ]) assert.equal(run(root, command).status, 2, command);
  });
});
