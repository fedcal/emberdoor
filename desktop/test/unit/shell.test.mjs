import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { claudeLink } from '../../src/computer/claude-link.mjs';
import { createAskPerson } from '../../src/main/confirm.mjs';
import { isAllowedRequest, isTrustedSender, lockContents, lockSession, NOWHERE, refusedArgument, resolverRules, windowPreferences } from '../../src/main/hardening.mjs';
import { menuTemplate } from '../../src/main/menu.mjs';
import { startOf, tellRefused } from '../../src/main/start.mjs';
import { CONTENT_SECURITY_POLICY, createPageHandler, PAGES } from '../../src/main/protocol.mjs';
import { translator } from '../../src/locales/index.mjs';


test('the window is isolated and has no Node.js', () => {
  const p = windowPreferences('/p.cjs', { developerTools: false });
  assert.deepEqual([p.contextIsolation, p.sandbox, p.webSecurity], [true, true, true]);
  assert.deepEqual([p.nodeIntegration, p.webviewTag, p.spellcheck, p.devTools], [false, false, false, false]);
});

test('a finished app accepts no argument but its own check, however it is written', () => {
  const systems = ['darwin', 'linux', 'win32'];
  const switches = ['--remote-debugging-port=9222', '-remote-debugging-port=0', '/REMOTE-DEBUGGING-PORT=1', '--inspect', '--no-sandbox', '--user-data-dir=/x', '--a-switch-nobody-knows', '--self-check=1', '--SELF-CHECK', '-', '--', '--=', ''];
  // Chromium takes these away from around an argument before it reads it.
  const spaced = switches.flatMap((one) => [' ', '\t', '\n', '\r', '\v', '\f', '\u00a0', '\ufeff'].flatMap((space) => [`${space}${one}`, `${one}${space}`]));
  for (const argument of [...switches, ...spaced, ' --self-check', '--self-check ', '/Users/maria/project', 'https://example.com', '-psn_0_1 --inspect']) {
    for (const platform of systems) assert.equal(refusedArgument(['/app', '--self-check', argument], platform), argument, JSON.stringify(argument));
  }
  for (const platform of systems) {
    assert.equal(refusedArgument(['--inspect'], platform), null, 'the first item is the program itself');
    assert.equal(refusedArgument(['/app', '--self-check'], platform), null);
    assert.equal(refusedArgument(['/app', '-psn_0_12345'], platform), platform === 'darwin' ? null : '-psn_0_12345');
  }
});

test('a finished app is alone, takes no folder from its surroundings and refuses switches; one being built does not', () => {
  const start = (packaged, ...argv) => startOf({ argv: ['/app', ...argv], env: { EMBERDOOR_DESKTOP_DATA: '/elsewhere' }, platform: 'linux', packaged });
  assert.deepEqual(start(true), { checking: false, refused: null, alone: true, data: null });
  assert.deepEqual(start(true, '--self-check'), { checking: true, refused: null, alone: false, data: null });
  assert.deepEqual(start(true, '-'), { checking: false, refused: '-', alone: true, data: null });
  assert.deepEqual(start(false, '--inspect'), { checking: false, refused: null, alone: false, data: '/elsewhere' });
  assert.equal(startOf({ argv: ['/app'], env: { EMBERDOOR_DESKTOP_DATA: '' }, platform: 'linux', packaged: false }).data, null);
});

test('who starts the app with something it refuses is told why, in their language, and a check of the package is not', () => {
  const told = (argv, languages) => {
    const boxes = [];
    tellRefused(startOf({ argv: ['/app', ...argv], env: {}, platform: 'win32', packaged: true }), { languages, box: (...texts) => boxes.push(texts) });
    return boxes;
  };
  const [[title, text]] = told(['C:\\project\u202e\nPress OK'], ['it-IT', 'en-US']);
  assert.equal(title, 'Emberdoor non si è aperta');
  assert.ok(text.includes('C:\\project\ufffd\ufffdPress OK\n\nPer sicurezza'), text);
  assert.match(told(['--inspect'], [])[0][1], /^It was started with something it does not accept: --inspect\n/);
  assert.ok(told(['x'.repeat(5000)], ['en'])[0][1].length < 500);
  assert.deepEqual(told(['--inspect', '--self-check'], ['en']), []);
});

test('only the pages of the app are reachable', () => {
  assert.equal(isAllowedRequest('app://desktop/app.js'), true);
  assert.deepEqual([isAllowedRequest('devtools://devtools/x.js', { developerTools: true }), isAllowedRequest('devtools://devtools/x.js', { developerTools: false }), isAllowedRequest('devtools://devtools/x.js')], [true, false, false]);
  for (const url of ['https://example.com/', 'http://127.0.0.1/', 'file:///etc/passwd', 'app://desktop.evil/', 'ws://example.com/', 'data:text/html,x']) assert.equal(isAllowedRequest(url), false, url);
});

test('permissions, downloads, navigation and new windows are denied', () => {
  const session = { handlers: {}, setProxy: async (proxy) => { session.proxy = proxy; }, webRequest: { onBeforeRequest: (f) => { session.request = f; } }, on: (name, f) => { session.handlers[name] = f; } };
  for (const name of ['setPermissionRequestHandler', 'setPermissionCheckHandler', 'setDevicePermissionHandler']) session[name] = (f) => { session[name].given = f; };
  session.setSpellCheckerEnabled = (on) => { session.spelling = on; };
  session.setSpellCheckerLanguages = (languages) => { session.languages = languages; };
  lockSession(session);
  assert.deepEqual([session.spelling, session.languages], [false, []], 'no dictionary is asked for');
  let allowed;
  session.setPermissionRequestHandler.given(null, 'media', (v) => { allowed = v; });
  assert.deepEqual([allowed, session.setPermissionCheckHandler.given(), session.setDevicePermissionHandler.given()], [false, false, false]);
  session.request({ url: 'https://example.com/' }, (v) => { allowed = v; });
  assert.deepEqual(allowed, { cancel: true });

  const contents = { handlers: {}, setWebRTCIPHandlingPolicy: (policy) => { contents.policy = policy; }, on: (name, f) => { contents.handlers[name] = f; }, setWindowOpenHandler: (f) => { contents.open = f; } };
  lockContents(contents);
  assert.deepEqual(Object.keys(contents.handlers).sort(), ['will-attach-webview', 'will-frame-navigate', 'will-navigate', 'will-redirect'], 'a page, a frame in it, an answer that sends elsewhere, and a page inside a page');
  for (const handler of [session.handlers['will-download'], ...Object.values(contents.handlers)]) {
    let prevented = false;
    handler({ preventDefault: () => { prevented = true; } });
    assert.equal(prevented, true);
  }
  assert.deepEqual(contents.open({ url: 'https://example.com' }), { action: 'deny' });
  assert.equal(contents.policy, 'disable_non_proxied_udp');
  assert.deepEqual(session.proxy, NOWHERE);
  assert.deepEqual([resolverRules(), resolverRules(['github.com', 'example.org'])], ['MAP * ~NOTFOUND', 'MAP * ~NOTFOUND, EXCLUDE github.com, EXCLUDE example.org']);
});

test('a command is taken only from our own page in the main frame of our own window', () => {
  const mainFrame = { url: 'app://desktop/index.html' };
  const contents = { mainFrame };
  assert.equal(isTrustedSender({ sender: contents, senderFrame: mainFrame }, contents), true);
  assert.equal(isTrustedSender({ sender: contents, senderFrame: { url: mainFrame.url } }, contents), false);
  assert.equal(isTrustedSender({ sender: {}, senderFrame: mainFrame }, contents), false);
  assert.equal(isTrustedSender({ sender: contents, senderFrame: null }, contents), false);
  mainFrame.url = 'https://example.com/';
  assert.equal(isTrustedSender({ sender: contents, senderFrame: mainFrame }, contents), false);
});

test('every page of the list is served with the policy, and nothing else is', async (t) => {
  const directory = mkdtempSync(path.join(os.tmpdir(), 'emberdoor-pages-'));
  t.after(() => rmSync(directory, { recursive: true }));
  for (const page of [...PAGES, '/other.js']) writeFileSync(path.join(directory, page), page);
  const get = createPageHandler(directory);
  for (const page of PAGES) {
    const response = await get({ url: `app://desktop${page}`, method: 'GET' });
    assert.deepEqual([response.status, response.headers.get('content-security-policy')], [200, CONTENT_SECURITY_POLICY], page);
  }
  for (const url of ['app://desktop/', 'app://desktop/other.js', 'app://desktop/../main/main.mjs', 'app://desktop/%2e%2e/main/main.mjs', 'app://desktop/constructor', 'app://other/index.html', 'nonsense']) {
    assert.equal((await get({ url, method: 'GET' })).status, 404, url);
  }
  assert.equal((await get({ url: 'app://desktop/index.html', method: 'POST' })).status, 404);
  assert.doesNotMatch(CONTENT_SECURITY_POLICY, /unsafe|http|\*/);
});

test('the only thing the policy allows beyond our own files is a style block with nothing in it', () => {
  const allowed = CONTENT_SECURITY_POLICY.split('; ').flatMap((rule) => rule.split(' ').slice(1)).filter((source) => !["'none'", "'self'", "'script'"].includes(source));
  assert.deepEqual(allowed, [`'sha256-${createHash('sha256').update('').digest('base64')}'`]);
  assert.match(CONTENT_SECURITY_POLICY, /script-src 'self';/);
});

const promotion = { version: '1.8.0', from: 'acceptance', to: 'production', tasks: ['PAY-41'], requestedBy: 'Dario Conti' };
async function askWith(response, over = {}) {
  let shown;
  const dialog = { showMessageBox: async (_window, options) => { shown = options; return { response }; } };
  const yes = await createAskPerson({ dialog, window: () => null, translate: () => translator('en') })({ promotion, decision: 'approve', person: 'maria', demo: true, ...over });
  return { yes, shown };
}

test('the dialog names the promotion, defaults to Cancel, and only its second button is a yes', async () => {
  const { yes, shown } = await askWith(1);
  assert.equal(yes, true);
  assert.deepEqual([shown.defaultId, shown.cancelId, shown.buttons[0]], [0, 0, 'Cancel']);
  assert.match(shown.message, /1\.8\.0 for production/);
  assert.equal((await askWith(0)).yes, false);
});

test('the dialog says when data is invented, and always that nothing enforces the decision', async () => {
  const loose = (await askWith(0)).shown;
  assert.match(loose.detail, /^Demo:/);
  assert.match(loose.detail, /Not enforced: no platform holds this release/);
  assert.equal(loose.buttons[1], 'Note my approval');
  const real = (await askWith(0, { demo: false })).shown;
  assert.doesNotMatch(real.detail, /Demo/);
  assert.match(real.detail, /Not enforced/);
});

test('the link to Claude Code carries a folder and no prompt', () => {
  assert.equal(claudeLink('/work/a b&c', 'linux'), 'claude-cli://open?cwd=%2Fwork%2Fa%20b%26c');
  assert.equal(claudeLink('C:\\work', 'win32'), 'claude-cli://open?cwd=C%3A%5Cwork');
  for (const bad of ['work', '//server/share', '/work/../etc', '/work/\u202egnp', '/work/\n']) assert.equal(claudeLink(bad, 'linux'), null, JSON.stringify(bad));
  assert.equal(claudeLink('\\\\server\\share', 'win32'), null);
});

test('the menu has the zoom and full screen on every system, and a package has no developer tools', () => {
  for (const platform of ['darwin', 'win32', 'linux']) {
    const asked = [];
    const template = menuTemplate(translator('it'), { platform, developerTools: false, zoom: (request) => asked.push(request) });
    const items = template.flatMap(({ submenu = [] }) => submenu);
    for (const item of items.filter(({ id }) => id?.startsWith('zoom-'))) { item.click(item, null, {}); item.click(item, null, { triggeredByAccelerator: true }); }
    assert.deepEqual(asked, ['reset', 'in', 'out'], 'once each: the keys are read elsewhere');
    assert.equal(items.find(({ role }) => role === 'togglefullscreen').accelerator, platform === 'darwin' ? 'Ctrl+Cmd+F' : 'F11');
    assert.doesNotMatch(JSON.stringify(template), /toggleDevTools|"menu\.|"(?:zoomIn|zoomOut|resetZoom)"/);
  }
});

test('the pages are served also when the runtime has no clock yet: without one its fetch library does not load, and the app ends at start', async () => {
  const code = `
    Object.defineProperty(globalThis, 'performance', { value: undefined, writable: true, configurable: true });
    const { createPageHandler } = await import(${JSON.stringify(new URL('../../src/main/protocol.mjs', import.meta.url).href)});
    console.log((await createPageHandler('/nowhere')({ url: 'app://desktop/other', method: 'GET' })).status);`;
  const { stdout } = await promisify(execFile)(process.execPath, ['--input-type=module', '-e', code]);
  assert.equal(stdout.trim(), '404');
});
