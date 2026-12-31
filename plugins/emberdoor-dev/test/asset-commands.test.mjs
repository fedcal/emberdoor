/**
 * The commands and the facts inside the design and frontend assets (REQ-CRAFT-108, 113, 117 to 124).
 *
 * A command printed in a skill is code that nobody compiles. These tests take it out of the page and
 * run it on a fixture, so that the page and the behaviour cannot drift apart.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const PLUGIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const page = (rel) => fs.readFileSync(path.join(PLUGIN, rel), 'utf8').replace(/\r\n/g, '\n');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-assets-'));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));
const posix = process.platform !== 'win32';

describe('angular-component probe E', () => {
  const command = /^grep -rlE? "?'?.*input.*\| wc -l$/m.exec(page('skills/angular-component/SKILL.md'))?.[0];

  test('counts a file with signal inputs and leaves a decorator one out', { skip: !posix }, () => {
    const src = path.join(tmp, 'probe', 'src');
    fs.mkdirSync(src, { recursive: true });
    fs.writeFileSync(path.join(src, 'a.component.ts'), 'export class A {\n  name = input.required<string>();\n  n = input(0);\n  done = output<void>();\n}\n');
    fs.writeFileSync(path.join(src, 'b.component.ts'), 'export class B {\n  @Input() name = "";\n  el = this.form.input;\n}\n');
    assert.ok(command, 'the probe is still on the page');
    const r = spawnSync('bash', ['-c', command], { cwd: path.dirname(src), encoding: 'utf8' });
    assert.equal(r.stderr, '');
    assert.equal(r.stdout.trim(), '1');
  });
});

describe('frontend-performance-engineer: the compressed-size gate', () => {
  const body = page('agents/frontend-performance-engineer.md');
  const script = /node -e '\n([\s\S]*?)\n' dist\//.exec(body)?.[1];
  const run = (dir) => spawnSync(process.execPath, ['-e', script, dir], { encoding: 'utf8' });
  const dir = (name, files) => {
    const d = path.join(tmp, name);
    for (const [f, data] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true });
      fs.writeFileSync(path.join(d, f), data);
    }
    fs.mkdirSync(d, { recursive: true });
    return d;
  };
  // Pseudo-random bytes do not compress, so the size on the wire is the size of the file.
  const noise = (n) => { let x = 1; return Buffer.from(Array.from({ length: n }, () => { x = (x * 48271) % 2147483647; return x & 255; })); };

  test('an empty or a missing directory is could-not-measure, not a pass', () => {
    assert.equal(run(dir('empty', {})).status, 2);
    assert.equal(run(path.join(tmp, 'nowhere')).status, 2);
  });
  test('it fails over the limit, counting files in subdirectories', () => {
    assert.equal(run(dir('big', { 'main.js': 'x', 'chunks/a.js': noise(310 * 1024) })).status, 1);
  });
  test('it passes under the limit', () => {
    assert.equal(run(dir('small', { 'main.js': 'console.log(1)' })).status, 0);
  });
});

describe('facts that were wrong and must not come back', () => {
  test('the Lighthouse sample asserts no audit that Lighthouse 13 removed', () => {
    const sample = /"assertions": \{([\s\S]*?)\n {6}\}/.exec(page('agents/frontend-performance-engineer.md'))?.[1];
    assert.ok(sample);
    assert.doesNotMatch(sample, /uses-responsive-images/);
    assert.match(sample, /image-delivery-insight/);
  });
  test('EN 301 549 clause 9.2 is not called the whole Level AA set', () => {
    const text = page('agents/accessibility-engineer.md');
    assert.doesNotMatch(text, /9\.2 covering the\s+Level AA set/);
    assert.match(text, /clause 9\.6/);
  });
  test('the Angular test command names a browser only for Karma', () => {
    for (const f of ['agents/angular-engineer.md', 'skills/angular-component/SKILL.md']) {
      for (const line of page(f).split('\n').filter((l) => l.includes('ChromeHeadless'))) assert.match(line, /Karma/, `${f}: ${line}`);
    }
  });
  test('the forced-colours example does not switch the adjustment off', () => {
    assert.doesNotMatch(page('skills/design-tokens/references/theming.md'), /\{[^}]*forced-color-adjust:\s*none/);
  });
  test('SC 2.4.11 is not given as the rule an invisible focus ring breaks', () => {
    assert.doesNotMatch(page('skills/design-tokens/references/contrast-validation.md'), /fails SC 2\.4\.11/);
  });
  test('the contrast snippet for the console does not round a failure into a pass', () => {
    const code = /## 5\. Contrast maths[\s\S]*?```js\n([\s\S]*?)\nratio\(/.exec(page('skills/audit-accessibility/references/manual-checks.md'))?.[1];
    const ratio = new Function(`${code}\nreturn ratio;`)();
    assert.ok(ratio([108, 123, 103], [255, 255, 255]) < 4.5);
    assert.ok(Math.abs(ratio([0, 0, 0], [255, 255, 255]) - 21) < 1e-9);
  });
});

describe('the older assets point to the palette and style checks (REQ-CRAFT-111, -113, -114, -123)', () => {
  for (const [file, names] of [
    ['skills/design-tokens/SKILL.md', ['design-palette', 'check-palette.mjs', 'apply-visual-style/scripts/check-glass.mjs']],
    ['skills/ux-review/SKILL.md', ['design-palette/scripts/check-palette.mjs', 'apply-visual-style/scripts/check-glass.mjs']],
    ['skills/audit-accessibility/SKILL.md', ['design-palette/scripts/check-palette.mjs', 'apply-visual-style/scripts/check-glass.mjs', 'design-tokens/scripts/check-token-contrast.mjs']],
    ['agents/ux-architect.md', ['`design-palette`', '`apply-visual-style`', 'design-palette/scripts/check-palette.mjs', 'apply-visual-style/scripts/check-glass.mjs']],
  ]) test(file, () => { for (const name of names) assert.ok(page(file).includes(name), name); });

  test('every script path a page names exists', () => {
    for (const file of ['skills/design-tokens/SKILL.md', 'skills/ux-review/SKILL.md', 'skills/audit-accessibility/SKILL.md']) {
      for (const [, rel] of page(file).matchAll(/\$\{CLAUDE_SKILL_DIR\}\/\.\.\/([\w./-]+\.mjs)/g)) {
        assert.ok(fs.existsSync(path.join(PLUGIN, 'skills', rel)), rel);
      }
    }
  });
});
