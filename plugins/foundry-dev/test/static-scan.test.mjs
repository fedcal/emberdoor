/** The static accessibility scan reads every template syntax (REQ-CRAFT-112). */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'skills', 'audit-accessibility', 'scripts', 'static-scan.mjs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'foundry-a11y-'));
after(() => fs.rmSync(dir, { recursive: true, force: true }));
let n = 0;
function scan(files) {
  const base = path.join(dir, `s${n += 1}`);
  fs.mkdirSync(base);
  for (const [f, text] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(base, f)), { recursive: true }); fs.writeFileSync(path.join(base, f), text); }
  const r = spawnSync(process.execPath, [SCRIPT, base], { encoding: 'utf8' });
  return { code: r.status, all: r.stdout + r.stderr };
}

describe('a click on something that is not a control (SC 2.1.1)', () => {
  for (const [stack, file, text] of [
    ['HTML', 'a.html', '<p>x</p>\n<div onclick="go()">Open</div>'],
    ['React', 'A.jsx', 'export const A = () => (\n  <div className="c" onClick={() => items.length > 0 && open()}>Open</div>);'],
    ['Vue', 'A.vue', '<template>\n<div @click.stop="open">Open</div></template>'],
    ['Svelte 5', 'A.svelte', '<script>let a=1</script>\n<div onclick={() => open(a > 1)}>Open</div>'],
    ['Angular', 'a.component.html', '<b>x</b>\n<div (click)="open()">Open</div>'],
    ['Angular inline template', 'a.component.ts', '@Component({ template: `\n<div (click)="open()">Open</div>` })'],
  ]) test(`${stack}: found with its line`, () => {
    const r = scan({ [file]: text });
    assert.equal(r.code, 1, r.all);
    assert.match(r.all, new RegExp(`${file.replace('.', '\\.')}:2\\b.*2\\.1\\.1`));
  });

  test('controls, components and a full role pattern are not findings', () => {
    const r = scan({ 'A.tsx': '<><button onClick={a}>x</button><Card onClick={a} /><a href="/" onClick={a}>x</a><div role="button" tabIndex={0} onClick={a} onKeyDown={b}>x</div></>' });
    assert.equal(r.code, 0, r.all);
  });
  test('code that only looks like markup is left alone', () => {
    assert.equal(scan({ 'a.html': '<!-- <div onclick="x()"> --><p>ok</p>' }).code, 0);
  });
});

describe('the other two checks', () => {
  test('a positive tabindex in any syntax (SC 2.4.3)', () => {
    for (const f of [{ 'a.html': '<input tabindex="2">' }, { 'A.jsx': '<input tabIndex={3} />' }, { 'a.vue': '<input :tabindex="4">' }]) {
      const r = scan(f);
      assert.equal(r.code, 1);
      assert.match(r.all, /2\.4\.3/);
    }
    assert.equal(scan({ 'a.html': '<div tabindex="-1"></div><div tabindex="0"></div>' }).code, 0);
  });
  test('an outline removed with nothing in its place (SC 2.4.7)', () => {
    assert.equal(scan({ 'a.scss': 'button:focus { outline: none; }' }).code, 1);
    assert.equal(scan({ 'a.css': '.x:focus-visible { outline: 0; box-shadow: 0 0 0 3px blue; }' }).code, 0);
    assert.equal(scan({ 'a.css': '.x:focus:not(:focus-visible) { outline: none; }' }).code, 0);
    // A border that is always there is not a focus style: the old search reported this line, and so does this scan.
    assert.equal(scan({ 'a.css': 'button { outline: none; border: 1px solid #ccc; }' }).code, 1);
  });
});

test('nothing to read is not a pass', () => {
  assert.equal(scan({ 'a.py': 'x = 1' }).code, 2);
  assert.equal(spawnSync(process.execPath, [SCRIPT, path.join(dir, 'missing')]).status, 2);
  assert.equal(spawnSync(process.execPath, [SCRIPT]).status, 2);
});
test('installed and built folders are skipped', () => {
  assert.equal(scan({ 'a.html': '<p>ok</p>', 'node_modules/x/a.html': '<div onclick="x()">y</div>', 'dist/a.html': '<div onclick="x()">y</div>' }).code, 0);
});
