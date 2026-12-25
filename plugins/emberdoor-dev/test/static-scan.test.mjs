/** The static accessibility scan reads every template syntax (REQ-CRAFT-112). */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'skills', 'audit-accessibility', 'scripts', 'static-scan.mjs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-a11y-'));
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

  test('controls, components named for a control and a full role pattern are not findings', () => {
    const r = scan({ 'A.tsx': '<><button onClick={a}>x</button><IconButton onClick={a} /><a href="/" onClick={a}>x</a><div role="button" tabIndex={0} onClick={a} onKeyDown={b}>x</div></>' });
    assert.equal(r.code, 0, r.all);
  });
  test('code that only looks like markup is left alone', () => {
    assert.equal(scan({ 'a.html': '<!-- <div onclick="x()"> --><p>ok</p>' }).code, 0);
  });
});

describe('review findings H1 and H2: hosts, links without href, fake keyboard patterns', () => {
  for (const [what, file, text] of [
    ['an Angular component host', 'a.html', '<app-card (click)="open()">x</app-card>'],
    ['a React component', 'B.tsx', 'const A = () => <Card onClick={go} />;'],
    ['a Vue custom element', 'C.vue', '<template><router-view @click="go" /></template>'],
    ['a Svelte component', 'D.svelte', '<Tile on:click={go} />'],
    ['an upper-case HTML tag', 'e.html', '<DIV ONCLICK="go()">x</DIV>'],
    ['a link with no href', 'f.html', '<a (click)="go()">x</a>'],
    ['a React link with no href', 'G.jsx', '<a onClick={go}>x</a>'],
    ['role presentation', 'h.html', '<div (click)="a()" role="presentation" tabindex="0" (keydown)="a()">x</div>'],
    ['a key handler that misses Enter', 'i.html', '<div (click)="a()" role="button" tabindex="0" (keydown.space)="a()">x</div>'],
    ['a role pattern that cannot take focus', 'j.html', '<div (click)="a()" role="button" tabindex="-1" (keydown)="a()">x</div>'],
  ]) test(`${what} is a candidate`, () => {
    const r = scan({ [file]: text });
    assert.equal(r.code, 1, r.all);
    assert.match(r.all, /2\.1\.1/);
  });

  test('a host click listener in a component class is a candidate', () => {
    const r = scan({ 'card.component.ts': "@Component({ selector: 'app-card', template: '<p>x</p>' })\nexport class Card {\n  @HostListener('click') open() {}\n}" });
    assert.equal(r.code, 1, r.all);
    assert.match(r.all, /card\.component\.ts:3\b.*2\.1\.1/);
  });

  test('honest twins: real links, a host that is focusable and answers Enter, a complete Vue pattern', () => {
    assert.equal(scan({ 'a.html': '<a href="/x" (click)="go()">x</a><a routerLink="/x" (click)="go()">x</a><a [href]="u" (click)="go()">x</a>' }).code, 0);
    assert.equal(scan({ 'a.html': '<app-card role="button" tabindex="0" (click)="go()" (keydown.enter)="go()">x</app-card>' }).code, 0);
    assert.equal(scan({ 'A.vue': '<template><div role="link" tabindex="0" @click="go" @keyup.enter="go">x</div></template>' }).code, 0);
    assert.equal(scan({ 'card.component.ts': "@Component({ host: { role: 'button', tabindex: '0' } })\nexport class Card {\n  @HostListener('click') open() {}\n  @HostListener('keydown.enter') key() {}\n}" }).code, 0);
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
  test('review finding H3: replacements that show nothing are not replacements', () => {
    for (const css of [
      '.b:focus { outline: none; border: 0 }',
      '.c:focus { outline: 0 solid transparent }',
      '.d:focus { outline: none; box-shadow: 0 0 0 0 transparent }',
      '.d2:focus { outline: none; box-shadow: 0 0 0 3px transparent }',
      '.e { outline: 0 none }',
      '.f:focus { outline: none; background-color: transparent }',
      '.g:focus { outline-color: transparent }',
      '.h:focus { outline: none; border: none }',
    ]) assert.equal(scan({ 'a.css': css }).code, 1, css);
  });
  test('honest twins: a visible ring, shadow, border or background in the focus rule', () => {
    for (const css of [
      '.a:focus { outline: none; box-shadow: 0 0 0 3px #1a66ff }',
      '.b:focus-visible { outline: 0; border: 2px solid currentColor }',
      '.c:focus { outline: none; background-color: #ffe }',
      '.d:focus { outline: 2px solid #000 }',
      '.e:focus { outline: 2px solid transparent; box-shadow: 0 0 0 4px rgb(0 0 0 / 0.8) }',
    ]) assert.equal(scan({ 'a.css': css }).code, 0, css);
  });
});

test('review finding L1: a file that cannot be read is not a finding', { skip: process.platform === 'win32' || process.getuid?.() === 0 }, () => {
  const base = path.join(dir, 'unreadable');
  fs.mkdirSync(base);
  fs.writeFileSync(path.join(base, 'a.html'), '<p>x</p>');
  fs.chmodSync(path.join(base, 'a.html'), 0o000);
  const r = spawnSync(process.execPath, [SCRIPT, base], { encoding: 'utf8' });
  fs.chmodSync(path.join(base, 'a.html'), 0o644);
  assert.equal(r.status, 2, r.stderr);
  assert.match(r.stderr, /could not read/);
});
test('review finding L2: a linked file is read', { skip: process.platform === 'win32' }, () => {
  const base = path.join(dir, 'linked');
  fs.mkdirSync(base);
  fs.writeFileSync(path.join(dir, 'outside.html'), '<div onclick="x()">y</div>');
  fs.symlinkSync(path.join(dir, 'outside.html'), path.join(base, 'a.html'));
  assert.equal(spawnSync(process.execPath, [SCRIPT, base]).status, 1);
});
test('nothing to read is not a pass', () => {
  assert.equal(scan({ 'a.py': 'x = 1' }).code, 2);
  assert.equal(spawnSync(process.execPath, [SCRIPT, path.join(dir, 'missing')]).status, 2);
  assert.equal(spawnSync(process.execPath, [SCRIPT]).status, 2);
});
test('installed and built folders are skipped', () => {
  assert.equal(scan({ 'a.html': '<p>ok</p>', 'node_modules/x/a.html': '<div onclick="x()">y</div>', 'dist/a.html': '<div onclick="x()">y</div>' }).code, 0);
});

describe('re-verification N1 to N3', () => {
  test('N1: a hex colour with zero alpha shows nothing', () => {
    for (const css of [
      '.a:focus { outline: none; box-shadow: 0 0 0 2px #0000 }',
      '.a:focus { outline: none; background-color: #fff0 }',
      '.a:focus { outline: none; border: 2px solid #0000 }',
      '.a:focus { outline: none; box-shadow: 0 0 0 2px #00000000 }',
      '.a:focus { outline: 2px solid #ffffff00 }',
      '.a:focus { outline: none; border-width: 0; border-color: red }',
    ]) assert.equal(scan({ 'a.css': css }).code, 1, css);
  });
  test('N1 twin: an opaque hex of four or eight digits shows', () => {
    for (const css of [
      '.a:focus { outline: none; box-shadow: 0 0 0 2px #000f }',
      '.a:focus { outline: none; border: 2px solid #1a66ffff }',
      '.a:focus { outline: none; background-color: #ffe }',
    ]) assert.equal(scan({ 'a.css': css }).code, 0, css);
  });
  test('N2: a control word must be a whole segment of the name', () => {
    for (const tag of ['app-hotlink', 'app-pill-chip', 'app-unlink', 'Hotlink', 'PillChip']) {
      const r = scan({ 'a.html': `<${tag} (click)="go()">x</${tag}>` });
      assert.equal(r.code, 1, `${tag}\n${r.all}`);
    }
  });
  test('N2 twin: a host named for a control is assumed, and named in the output', () => {
    const r = scan({ 'A.tsx': '<><IconButton onClick={a} /><StartTab onClick={a} /></>', 'a.html': '<app-menu-item (click)="a()">x</app-menu-item>' });
    assert.equal(r.code, 0, r.all);
    assert.match(r.all, /3 component hosts named for a control were assumed/);
    assert.match(r.all, /assumed {2}<IconButton>/);
  });
  test('N3: a bound negative tabindex, a no-op key handler and other pointer handlers are candidates', () => {
    for (const html of [
      '<div role="button" [tabindex]="-1" (click)="a()" (keydown.enter)="a()">x</div>',
      '<div role="button" tabindex="0" (click)="a()" (keydown)="noop()">x</div>',
      '<div role="button" tabindex="0" (click)="a()" (keydown)="">x</div>',
      '<div (dblclick)="a()">x</div>',
      '<div (mousedown)="a()">x</div>',
      '<div (pointerup)="a()">x</div>',
    ]) assert.equal(scan({ 'a.html': html }).code, 1, html);
    for (const jsx of ['<div onDoubleClick={a} />', '<div onMouseDown={a} />', '<div onPointerUp={a} />', '<div role="button" tabIndex={0} onClick={a} onKeyDown={() => {}} />']) {
      assert.equal(scan({ 'A.jsx': jsx }).code, 1, jsx);
    }
  });
  test('N3 twin: a bound tabindex of 0 or an expression, and a real key handler, pass', () => {
    for (const html of [
      '<div role="button" [tabindex]="0" (click)="a()" (keydown.enter)="a()">x</div>',
      '<div role="button" [tabindex]="disabled ? -1 : 0" (click)="a()" (keydown)="onKey($event)">x</div>',
      '<button (mousedown)="a()">x</button>',
    ]) assert.equal(scan({ 'a.html': html }).code, 0, html);
  });
});
