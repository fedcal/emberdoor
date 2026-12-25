// What Emberdoor's own validator knows about the Claude Code surface: the hook events it accepts and
// the argument placeholders a skill body can hit by accident. Both moved between 2.1.332 and 2.1.352
// (changelog 2.1.335: the Interrupt event; 2.1.347: `$N` is one digit).
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from './bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';

import { HOOK_EVENTS } from '../../../scripts/lib/hook-events.mjs';
import { findArgumentPlaceholders } from '../../../scripts/lib/skill-placeholders.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const temps = [];
after(() => { for (const d of temps) fs.rmSync(d, { recursive: true, force: true }); });

/** A copy of the repository with one file changed, run through the real validator. */
function validateCopy(edit) {
  const dest = fs.mkdtempSync(path.join(os.tmpdir(), 'platform-surface-'));
  temps.push(dest);
  const skip = new Set(['.git', 'node_modules', 'dist', '.astro', 'worktrees']);
  fs.cpSync(REPO, dest, { recursive: true, filter: (src) => !skip.has(path.basename(src)) });
  edit(dest);
  return spawnSync(process.execPath, [path.join(dest, 'scripts', 'validate-assets.mjs')], { cwd: dest, encoding: 'utf8' });
}

describe('hook events', () => {
  test('the list holds 35 distinct events, Interrupt among them', () => {
    assert.equal(new Set(HOOK_EVENTS).size, HOOK_EVENTS.length);
    assert.equal(HOOK_EVENTS.length, 35);
    assert.ok(HOOK_EVENTS.includes('Interrupt'));
  });

  test('AUTHORING.md section 1.5 lists exactly the events the validator accepts', () => {
    const authoring = fs.readFileSync(path.join(REPO, 'AUTHORING.md'), 'utf8');
    const m = /The full set:([\s\S]*?)— the same list `scripts\/lib\/hook-events\.mjs`/.exec(authoring);
    assert.ok(m, 'AUTHORING.md must state the full set and name scripts/lib/hook-events.mjs as the same list');
    const listed = [...m[1].matchAll(/`([A-Za-z]+)`/g)].map((x) => x[1]);
    assert.deepEqual([...listed].sort(), [...HOOK_EVENTS].sort());
  });

  test('validate-assets rejects an event Claude Code does not have and accepts Interrupt', () => {
    const r = validateCopy((dest) => {
      const file = path.join(dest, 'plugins', 'emberdoor-growth', 'hooks', 'hooks.json');
      const cfg = JSON.parse(fs.readFileSync(file, 'utf8'));
      const next = { ...cfg, hooks: { ...cfg.hooks, Interrupt: [], BogusEvent: [] } };
      fs.writeFileSync(file, JSON.stringify(next, null, 2));
    });
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stdout, /"BogusEvent" is not a Claude Code hook event/);
    assert.doesNotMatch(r.stdout, /"Interrupt" is not a Claude Code hook event/);
  });
});

describe('argument placeholders in a skill body', () => {
  const hits = (s) => findArgumentPlaceholders(s).map((h) => `${h.line}:${h.token}`);

  test('an unescaped single-digit $N is found with its line', () => {
    assert.deepEqual(hits("a\nawk '{print $7}' f"), ['2:$7']);
    assert.deepEqual(hits('{a[NR]=$1} and s+=$2'), ['1:$1', '1:$2']);
    assert.deepEqual(hits('costs $1.00'), ['1:$1']);
  });

  test('text Claude Code leaves alone is not found', () => {
    assert.deepEqual(hits('a $20 plan, $1500 a month'), []); // two or more digits: literal since 2.1.347
    assert.deepEqual(hits('\\$1.00'), []);                     // the documented escape
    assert.deepEqual(hits("awk '{print $(7)}'"), []);          // the same awk field, never a placeholder
    assert.deepEqual(hits('$ARGUMENTS[1] $ARGUMENTS ${CLAUDE_SKILL_DIR} $HOME'), []);
  });

  test('a doubled backslash does not escape', () => {
    assert.deepEqual(hits('\\\\$1'), ['1:$1']);
  });

  test('validate-assets fails a skill that holds one, naming the line', () => {
    const r = validateCopy((dest) => {
      fs.appendFileSync(path.join(dest, 'plugins', 'emberdoor-pmo', 'skills', 'risk-review', 'SKILL.md'), "\nawk '{print $3}' f\n");
    });
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stdout, /risk-review[\\/]SKILL\.md.*\$3/);
  });

  test('no shipped skill holds one', () => {
    const found = [];
    const plugins = path.join(REPO, 'plugins');
    for (const p of fs.readdirSync(plugins)) {
      const skills = path.join(plugins, p, 'skills');
      if (!fs.existsSync(skills)) continue;
      for (const s of fs.readdirSync(skills)) {
        const file = path.join(skills, s, 'SKILL.md');
        if (!fs.existsSync(file)) continue;
        for (const h of findArgumentPlaceholders(fs.readFileSync(file, 'utf8'))) found.push(`${p}/${s}:${h.line} ${h.token}`);
      }
    }
    assert.deepEqual(found, []);
  });
});
