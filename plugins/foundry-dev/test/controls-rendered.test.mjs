/**
 * design-controls in a real browser: measured sizes, pages drawn by a script, and the reference used with the
 * keyboard. The browser code belongs to check-rendered-page: without that skill, or without a browser, these
 * tests are skipped and say so.
 */
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SKILLS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'skills');
const SCRIPT = path.join(SKILLS, 'design-controls', 'scripts', 'check-controls.mjs');
const TEMPLATES = path.join(SKILLS, 'design-controls', 'templates');
const DRIVER = path.join(SKILLS, 'check-rendered-page', 'scripts');
const kit = fs.existsSync(path.join(DRIVER, 'browser.mjs')) ? await import('../skills/check-rendered-page/scripts/browser.mjs') : null;
const found = kit?.findBrowser({});
const skip = !kit ? 'the skill check-rendered-page is not in this tree' : found.error ?? false;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'foundry-controls-page-'));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

describe('sizes measured in a browser', { skip }, () => {
  const run = (html, ...args) => {
    const file = path.join(tmp, 'p.html');
    fs.writeFileSync(file, `<!doctype html><html lang="en"><title>t</title><body>${html}`);
    const r = spawnSync(process.execPath, [SCRIPT, file, ...args], { encoding: 'utf8', timeout: 120_000 });
    return { code: r.status, out: r.stdout + r.stderr };
  };
  test('the reference is clean at both widths', () => {
    const r = spawnSync(process.execPath, [SCRIPT, path.join(TEMPLATES, 'index.html'), '--root', TEMPLATES], { encoding: 'utf8', timeout: 120_000 });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /sizes were measured/);
    assert.doesNotMatch(r.stdout, /^(FINDING|ADVICE|NOT CHECKED)/m);
  });
  test('two small buttons side by side are a finding; one alone in its space is not', () => {
    const small = '<button style="width:16px;height:16px;padding:0" aria-label="Close"></button>';
    const near = run(small + small);
    assert.equal(near.code, 1, near.out);
    assert.match(near.out, /target-size .*16 x 16/);
    assert.equal(run(`<div style="padding:40px">${small}</div>`).code, 0);
  });
  test('a fraction of a pixel lost by the browser is not a finding, and a finding at both widths says so', () => {
    const at = (w) => `<button style="width:${w}px;height:24px;padding:0" aria-label="Close"></button>`;
    assert.equal(run(at(23.98) + at(23.98)).code, 0);
    assert.match(run(at(23.5) + at(23.5)).out, /at 390 px and at the other width .*23\.5 x 24/);
  });
  test('a page drawn by a script is checked as it is drawn', () => {
    const r = run('<div id="root"></div><script>document.querySelector("#root").innerHTML = "<input placeholder=Name style=height:44px>"</script>');
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /placeholder-as-label/);
  });
  test('a page cannot write its own sizes', () => {
    assert.equal(run('<button data-foundry-box="90 90" style="width:16px;height:16px;padding:0" aria-label="Close"></button><button style="width:16px;height:16px;padding:0" aria-label="Open"></button>').code, 1);
  });
});

describe('the reference, used with the keyboard', { skip }, () => {
  let browser;
  let send;
  const js = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); assert.ok(!r.exceptionDetails, r.exceptionDetails?.exception?.description); return r.result.value; };
  const CODES = { Enter: 13, Escape: 27, Tab: 9, ArrowDown: 40, ArrowUp: 38, End: 35, Home: 36 };
  const press = async (key) => {
    const text = key === 'Enter' ? '\r' : key.length === 1 ? key : undefined;
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code: key, windowsVirtualKeyCode: CODES[key] ?? key.toUpperCase().charCodeAt(0), text });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code: key, windowsVirtualKeyCode: CODES[key] ?? key.toUpperCase().charCodeAt(0) });
  };
  const until = async (expression) => { for (let i = 0; i < 80; i += 1) { if (await js(expression)) return; await new Promise((r) => { setTimeout(r, 50); }); } assert.fail(`never true: ${expression}`); };
  const focus = () => js('document.activeElement.id || document.activeElement.textContent.trim()');

  before(async () => {
    browser = await kit.launch(found);
    const { targetId } = await browser.client.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await browser.client.send('Target.attachToTarget', { targetId, flatten: true });
    send = (method, params) => browser.client.send(method, params, sessionId);
    const css = ['tokens.css', 'controls.css'].map((f) => fs.readFileSync(path.join(TEMPLATES, f), 'utf8')).join('\n');
    // Read before replacing: a `$&` in a file must stay as it is.
    const html = fs.readFileSync(path.join(TEMPLATES, 'index.html'), 'utf8').replace(/<link rel="stylesheet"[^>]*>/g, '')
      .replace('</head>', () => `<style>${css}</style></head>`).replace('<script src="controls.js"></script>', () => `<script>${fs.readFileSync(path.join(TEMPLATES, 'controls.js'), 'utf8')}</script>`);
    await send('Page.enable');
    const { frameTree } = await send('Page.getFrameTree');
    await send('Page.setDocumentContent', { frameId: frameTree.frame.id, html });
  });
  after(async () => { await browser?.close(); });

  test('the menu opens, moves, finds by letter, and gives the focus back', async () => {
    await js('document.querySelector("#more button").focus()');
    await press('ArrowDown');
    assert.equal(await focus(), 'Archive the invoice');
    await press('d');
    assert.match(await focus(), /^Download/);
    await press('End');
    assert.equal(await focus(), 'Delete the invoice…');
    await press('Escape');
    assert.equal(await js('document.querySelector("#more-menu").hidden && document.activeElement.matches("[aria-haspopup]")'), true);
  });
  test('Space does an action that can be undone, and a disabled one does nothing', async () => {
    await press('s'); // nothing is open: the letter goes to the button and is ignored
    await press('ArrowDown');
    await press('s');
    assert.match(await focus(), /^Send a reminder/);
    await press('Enter');
    assert.deepEqual(await js('[document.querySelector("#more-menu").hidden, document.querySelector("#status").textContent]'), [false, '']);
    await press('Home');
    await press(' ');
    assert.match(await js('document.querySelector("#status").textContent'), /in the archive.*Take it back out/);
    assert.equal(await js('document.querySelector("#more-menu").hidden && document.activeElement.matches("[aria-haspopup]")'), true);
    await js('document.querySelector("#status").replaceChildren()');
  });
  test('deleting asks first, with the focus on the safe answer', async () => {
    await press('ArrowUp');
    await press('Enter');
    assert.equal(await focus(), 'Keep the invoice');
    await press('Escape');
    assert.equal(await js('document.querySelector("#confirm").open'), false);
    assert.equal(await js('document.querySelector("#status").textContent'), '');
  });
  test('the combobox suggests, marks the row for a screen reader, and takes it', async () => {
    await js('document.querySelector("#customer").focus()');
    for (const c of 'ro') await press(c);
    await until('document.querySelectorAll("#customer-list [role=option]").length === 2');
    assert.match(await js('document.querySelector("#customer-field [role=status]").textContent'), /^2 customers/);
    await press('ArrowDown');
    assert.equal(await js('document.getElementById(document.querySelector("#customer").getAttribute("aria-activedescendant")).textContent.trim()'), 'Rossi Ltd');
    await press('Enter');
    assert.deepEqual(await js('[document.querySelector("#customer").value, document.querySelector("#customer").getAttribute("aria-expanded"), document.activeElement.id]'), ['Rossi Ltd', 'false', 'customer']);
  });
  test('nothing found is said, and what was typed stays with its error', async () => {
    await press('x');
    await until('/No customer matches/.test(document.querySelector("#customer-field .popup-note").textContent)');
    assert.equal(await js('document.querySelector("#customer").getAttribute("aria-expanded")'), 'false');
    await press('Tab');
    assert.deepEqual(await js('[document.querySelector("#customer").value, document.querySelector("#customer").getAttribute("aria-invalid"), document.querySelector("#customer").getAttribute("aria-describedby")]'), ['Rossi Ltdx', 'true', 'customer-help customer-error']);
  });
  test('a wrong field is named and takes the focus; a right form is sent once', async () => {
    await js('document.querySelector("#save").click()');
    assert.equal(await focus(), 'email');
    assert.match(await js('document.querySelector("#email-error").textContent'), /^Enter the email/);
    await js('document.querySelector("#email").value = "a@example.com"; window.sent = 0; new MutationObserver(() => { window.sent += 1; }).observe(document.querySelector("#status"), { childList: true }); document.querySelector("#save").focus(); document.querySelector("#save").click(); document.querySelector("#save").click()');
    assert.deepEqual(await js('[document.querySelector("#save").getAttribute("aria-busy"), document.activeElement.id]'), ['true', 'save']);
    await until('/was saved/.test(document.querySelector("#status").textContent)');
    await new Promise((r) => { setTimeout(r, 300); });
    assert.equal(await js('window.sent'), 1);
    assert.equal(await js('document.querySelector("#save").hasAttribute("aria-busy")'), false);
  });
});
