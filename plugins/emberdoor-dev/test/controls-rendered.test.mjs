/**
 * design-controls in a real browser: measured sizes, pages drawn by a script, and the reference used with the
 * keyboard. The browser code belongs to check-rendered-page: without that skill, or without a browser, these
 * tests are skipped and say so.
 */
import './fixtures/own-home.mjs';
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
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-controls-page-'));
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
  test('the spacing exception: circle against circle, and circle against a larger target', () => {
    const at = (left, size, name) => `<button style="position:absolute;top:60px;left:${left}px;width:${size[0]}px;height:${size[1]}px;padding:0;border:0" aria-label="${name}"></button>`;
    assert.match(run(at(60, [10, 10], 'Close') + at(80, [10, 10], 'Open')).out, /target-size/, 'middles 20 px apart');
    assert.equal(run(at(60, [10, 10], 'Close') + at(84, [10, 10], 'Open')).code, 0, 'middles 24 px apart');
    assert.match(run(at(60, [10, 10], 'Close') + at(74, [100, 44], 'Open')).out, /target-size/, '9 px from the middle to the larger one');
    assert.equal(run(at(60, [10, 10], 'Close') + at(77, [100, 44], 'Open')).code, 0, '12 px from the middle to the larger one');
  });
  test('a stylesheet the browser could not have is not checked; one for paper is left out', () => {
    const button = '<button style="min-width:44px;min-height:44px">Print the page</button>';
    const r = run(`<link rel="stylesheet" href="https://cdn.example/x.css">${button}`);
    assert.equal(r.code, 2, r.out);
    assert.match(r.out, /NOT CHECKED {2}stylesheet/);
    assert.equal(run(`<style media="print">button:focus{outline:none}</style>${button}`).code, 0);
  });
  test('a page drawn by a script is checked as it is drawn', () => {
    const r = run('<div id="root"></div><script>document.querySelector("#root").innerHTML = "<input placeholder=Name style=height:44px>"</script>');
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /placeholder-as-label/);
  });
  test('a page cannot write its own sizes', () => {
    assert.equal(run('<button data-emberdoor-box="90 90" style="width:16px;height:16px;padding:0" aria-label="Close"></button><button style="width:16px;height:16px;padding:0" aria-label="Open"></button>').code, 1);
  });
});

describe('the reference, used with the keyboard', { skip }, () => {
  let browser;
  let send;
  const js = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); assert.ok(!r.exceptionDetails, r.exceptionDetails?.exception?.description); return r.result.value; };
  const CODES = { Enter: 13, Escape: 27, Tab: 9, Backspace: 8, ArrowDown: 40, ArrowUp: 38, End: 35, Home: 36 };
  const press = async (key) => {
    const text = key === 'Enter' ? '\r' : key.length === 1 ? key : undefined;
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code: key, windowsVirtualKeyCode: CODES[key] ?? key.toUpperCase().charCodeAt(0), text });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code: key, windowsVirtualKeyCode: CODES[key] ?? key.toUpperCase().charCodeAt(0) });
  };
  const until = async (expression) => { for (let i = 0; i < 80; i += 1) { if (await js(expression)) return; await new Promise((r) => { setTimeout(r, 50); }); } assert.fail(`never true: ${expression}`); };
  const pause = (ms) => new Promise((r) => { setTimeout(r, ms); });
  /** What a person sees: the texts of the elements that are displayed, have a size and stand inside the window. */
  const seen = (selector) => js(`[...document.querySelectorAll(${JSON.stringify(selector)})].filter((e) => { const r = e.getBoundingClientRect(); return e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) && r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight; }).map((e) => e.innerText.trim())`);
  /** Closed, and not only scrolled out of the window. */
  const closed = (selector) => js(`!document.querySelector(${JSON.stringify(selector)}).checkVisibility()`);
  const ROWS = '#customer-list [role=option]';
  const NOTE = '#customer-field .popup-note';
  const announced = () => js('document.querySelector("#customer-field [role=status]").textContent');
  const field = () => js('(({ value, attributes: a }) => ({ value, wrong: a["aria-invalid"]?.value ?? null, open: a["aria-expanded"].value }))(document.querySelector("#customer"))');
  /** A press of the pointer inside the hidden browser: the pointer of this computer does not move. */
  const click = async (selector) => {
    const { x, y } = await js(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.left + 20, y: r.top + r.height / 2 }; })()`);
    for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
  };
  /** The field empty, closed and in use, as on a new page. */
  const start = async (text = '') => {
    await js('document.activeElement.blur(); document.querySelector("#status").replaceChildren(); document.querySelector("#customer").value = ""; document.querySelector("#customer").dispatchEvent(new Event("input")); document.querySelector("#customer").focus()');
    await press('Escape');
    for (const c of text) await press(c);
  };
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
  test('Tab closes the menu, a press outside too, and a key held down does nothing', async () => {
    const open = async () => { await js('document.querySelector("#more button").focus()'); await press('ArrowDown'); assert.equal((await seen('#more-menu')).length, 1); };
    await open();
    await press('Tab');
    assert.equal(await closed('#more-menu'), true);
    await open();
    await click('h1'); // this scrolls the page: an open menu would leave the window
    assert.equal(await closed('#more-menu'), true);
    assert.equal(await js('document.querySelector("#more button").getAttribute("aria-expanded")'), 'false');
    await open();
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r', autoRepeat: true });
    assert.equal(await js('document.querySelector("#status").textContent'), '');
    await press('Escape');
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
    await start('ro');
    await pause(400);
    assert.deepEqual(await seen(ROWS), ['Rossi Ltd', 'Romano Studio']);
    assert.match(await announced(), /^2 customers/);
    await press('ArrowDown');
    assert.equal(await js('document.getElementById(document.querySelector("#customer").getAttribute("aria-activedescendant")).textContent.trim()'), 'Rossi Ltd');
    await press('Enter');
    assert.deepEqual(await field(), { value: 'Rossi Ltd', wrong: null, open: 'false' });
    assert.deepEqual(await seen(`${ROWS}, ${NOTE}`), []);
    assert.equal(await focus(), 'customer');
  });
  test('the loading sign of an older question does not cover the answer to the newer one', async () => {
    await start('r'); // the page answers one letter in 900 ms, two in 60
    await pause(80);
    await press('o');
    await pause(1500);
    assert.deepEqual(await seen(ROWS), ['Rossi Ltd', 'Romano Studio']);
    assert.deepEqual(await seen(NOTE), []);
    assert.match(await announced(), /^2 customers/);
  });
  test('a slow answer shows the loading sign and never an empty box', async () => {
    await start('r');
    await pause(100);
    assert.deepEqual(await seen('#customer-field .popup'), []);
    await pause(400);
    assert.deepEqual(await seen(NOTE), ['Looking for customers…']);
    await pause(900);
    assert.deepEqual(await seen(NOTE), []);
    assert.ok((await seen(ROWS)).length > 0);
  });
  test('closed before the answer, it says nothing more', async () => {
    await start('r');
    await press('Escape');
    await pause(1300);
    assert.deepEqual(await seen(`${ROWS}, ${NOTE}`), []);
    assert.equal(await announced(), '');
  });
  test('a name typed in full is taken, before the list came and in any case', async () => {
    for (const [typed, wait] of [['Rossi Ltd', 400], ['rossi ltd', 0]]) {
      await start(typed);
      await pause(wait);
      await press('Tab');
      await pause(300);
      assert.deepEqual(await field(), { value: 'Rossi Ltd', wrong: null, open: 'false' }, typed);
      assert.deepEqual(await seen('#customer-error'), []);
    }
  });
  test('a row still on the screen can be taken while the next answer is on its way', async () => {
    await start('ro');
    await pause(300);
    await js('window.thrown = []; addEventListener("error", (e) => thrown.push(e.message))');
    await press('Backspace'); // back to one letter: 900 ms
    await js('document.querySelector("#customer-list [role=option]").click()');
    assert.deepEqual(await js('window.thrown'), []);
    assert.deepEqual(await field(), { value: 'Rossi Ltd', wrong: null, open: 'false' });
    await pause(1200);
    assert.deepEqual(await seen(ROWS), []);
  });
  test('a row taken with the pointer leaves the focus in the field, and no error', async () => {
    await start('ro');
    await pause(300);
    await click('#customer-list [role=option]');
    await pause(200);
    assert.deepEqual(await field(), { value: 'Rossi Ltd', wrong: null, open: 'false' });
    assert.equal(await focus(), 'customer');
  });
  test('a list that did not load says so, and accuses nobody', async () => {
    await js('customers.filter = () => { throw new Error("offline"); }; 0');
    try {
      await start('ro');
      await pause(300);
      assert.match((await seen(NOTE))[0], /^The customers did not load/);
      await press('Tab');
      await pause(300);
      assert.match((await seen('#customer-error'))[0], /^The customers did not load/);
      assert.equal((await field()).value, 'ro');
    } finally { await js('delete customers.filter'); }
  });
  test('nothing found is said, and what was typed stays with its error, which is announced', async () => {
    await start('qq');
    await pause(300);
    assert.match((await seen(NOTE))[0], /^No customer matches “qq”/);
    assert.equal((await field()).open, 'false');
    await press('Tab');
    await pause(300);
    assert.deepEqual(await field(), { value: 'qq', wrong: 'true', open: 'false' });
    assert.match((await seen('#customer-error'))[0], /^“qq” is not in the list/);
    assert.equal(await js('document.querySelector("#customer").getAttribute("aria-describedby")'), 'customer-help customer-error');
    assert.match(await announced(), /^“qq” is not in the list/);
  });
  test('an error about a text goes away with that text', async () => {
    await js('document.querySelector("#customer").focus()');
    await press('Escape');
    assert.deepEqual(await field(), { value: '', wrong: null, open: 'false' });
    assert.deepEqual(await seen('#customer-error'), []);
  });
  test('at 400 % zoom the lists stay inside the window', async () => {
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 256, deviceScaleFactor: 1, mobile: false });
    try {
      const inside = (selector) => js(`(({ top, bottom, height }) => ({ top: top >= 0, bottom: bottom <= innerHeight, usable: height >= 44 }))(document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect())`);
      for (const block of ['start', 'center', 'end']) {
        await start();
        await js(`document.querySelector("#customer").scrollIntoView({ block: "${block}" })`);
        await press('ArrowDown');
        await pause(300);
        assert.deepEqual(await inside('#customer-field .popup'), { top: true, bottom: true, usable: true }, `suggestions, ${block}`);
        if (block === 'end') assert.ok(await js('document.querySelector("#customer-field .popup").getBoundingClientRect().bottom <= document.querySelector("#customer").getBoundingClientRect().top'), 'above, where the room is');
        await press('Escape');
        await js(`document.querySelector("#more button").focus(); document.querySelector("#more button").scrollIntoView({ block: "${block}" })`);
        await press('ArrowDown');
        assert.deepEqual(await inside('#more-menu'), { top: true, bottom: true, usable: true }, `menu, ${block}`);
        await press('Escape');
      }
    } finally { await send('Emulation.clearDeviceMetricsOverride'); }
  });
  test('closing a message, or undoing, gives the focus back to what caused it', async () => {
    const archive = async () => { await js('document.querySelector("#more button").focus()'); await press('ArrowDown'); await press('Enter'); };
    const onMenuButton = () => js('document.activeElement.matches("#more [aria-haspopup]")');
    await archive();
    await js('document.querySelector("#status [aria-label]").focus()');
    await press('Enter');
    assert.deepEqual([await js('document.querySelector("#status").textContent'), await onMenuButton()], ['', true]);
    await archive();
    await js('document.querySelector("#status button").focus()');
    await press('Enter');
    assert.match(await js('document.querySelector("#status").textContent'), /out of the archive/);
    assert.equal(await onMenuButton(), true);
  });
  test('the form is not saved without a customer from the list, and the first wrong field takes the focus', async () => {
    await js('document.querySelector("#email").value = "a@example.com"');
    for (const [typed, says] of [['qq', /^“qq” is not in the list/], ['', /^Choose the customer/]]) {
      await start(typed);
      await js('document.querySelector("#save").focus()');
      await press('Enter');
      await pause(1900);
      assert.deepEqual([await focus(), (await field()).wrong, await js('document.querySelector("#status").textContent')], ['customer', 'true', ''], typed);
      assert.match((await seen('#customer-error'))[0], says);
    }
  });
  test('the error of a field that must be filled stays when the person moves on, and goes when they write', async () => {
    await start();
    await js('document.querySelector("#save").focus()');
    await press('Enter');
    await until('document.activeElement.id === "customer"');
    assert.match((await seen('#customer-error'))[0], /^Choose the customer/);
    await press('Tab');
    await pause(300);
    assert.notEqual(await focus(), 'customer');
    assert.match((await seen('#customer-error'))[0], /^Choose the customer/);
    assert.equal((await field()).wrong, 'true');
    await js('document.querySelector("#customer").focus()');
    await press('r');
    assert.equal(await closed('#customer-error'), true);
  });
  test('a person who only passes through the empty field is not accused', async () => {
    await start();
    await press('Tab');
    await pause(300);
    assert.deepEqual(await field(), { value: '', wrong: null, open: 'false' });
    assert.equal(await closed('#customer-error'), true);
  });
  test('Enter that ends a composed text takes no row', async () => {
    await start('ro');
    await pause(300);
    await press('ArrowDown');
    const rows = await seen(ROWS);
    assert.ok(rows.length > 0);
    assert.equal(await js('document.querySelector("#customer").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", isComposing: true, bubbles: true, cancelable: true }))'), true, 'the key is left to the browser');
    assert.deepEqual([(await field()).value, await seen(ROWS)], ['ro', rows]);
    await press('Enter');
    assert.equal((await field()).value, 'Rossi Ltd');
  });
  test('a wrong field is named and takes the focus; a right form is sent once', async () => {
    await start('Rossi Ltd');
    await js('document.querySelector("#email").value = ""; document.querySelector("#save").focus()');
    await press('Enter');
    await until('document.activeElement.id === "email"');
    assert.match((await seen('#email-error'))[0], /^Enter the email/);
    await js('document.querySelector("#email").value = "a@example.com"; window.sent = 0; new MutationObserver(() => { window.sent += 1; }).observe(document.querySelector("#status"), { childList: true }); document.querySelector("#save").focus(); document.querySelector("#save").click(); document.querySelector("#save").click()');
    assert.deepEqual(await js('[document.querySelector("#save").getAttribute("aria-busy"), document.activeElement.id]'), ['true', 'save']);
    await until('/was saved/.test(document.querySelector("#status").textContent)');
    await new Promise((r) => { setTimeout(r, 300); });
    assert.equal(await js('window.sent'), 1);
    assert.equal(await js('document.querySelector("#save").hasAttribute("aria-busy")'), false);
  });
});
