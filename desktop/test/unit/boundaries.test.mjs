import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = fileURLToPath(new URL('../../', import.meta.url));
const ROOT = path.dirname(path.resolve(APP));

function sources(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === 'node_modules') return [];
    const file = path.join(directory, entry.name);
    return entry.isDirectory() ? sources(file) : /\.(mjs|cjs|js|jsx)$/.test(entry.name) ? [file] : [];
  });
}
const imports = (file) => [...readFileSync(file, 'utf8').matchAll(/(?:from\s+|import\s*\(\s*|require\(\s*|import\s+)['"]([^'"]+)['"]/g)].map((m) => m[1]);
const reaches = (file, target) => imports(file).some((i) => i.startsWith('.') && path.resolve(path.dirname(file), i).startsWith(target));

test('no plugin imports from the app, and the app imports from no plugin', () => {
  const plugins = path.join(ROOT, 'plugins');
  assert.ok(existsSync(plugins));
  assert.deepEqual(sources(plugins).filter((f) => reaches(f, path.resolve(APP) + path.sep)), []);
  assert.deepEqual(sources(path.join(APP, 'src')).filter((f) => reaches(f, plugins)), []);
});

/** Which folders and packages each layer may use. React Native can replace the screens' platform only while this holds. */
const LAYERS = {
  core: { folders: ['core'], packages: [] },
  locales: { folders: ['locales'], packages: [] },
  ui: { folders: ['ui', 'core', 'locales'], packages: ['react', 'react-native'] },
  web: { folders: ['web', 'ui', 'core'], packages: ['react', 'react-dom/client'] },
  computer: { folders: ['computer', 'core'], packages: ['node:'] },
  main: { folders: ['main', 'computer', 'core', 'locales'], packages: ['node:', 'electron'] },
  preload: { folders: [], packages: ['electron'] },
};
/** Names and spellings that exist in a browser, in Electron or in Node.js, and not in React Native. */
const FOREIGN = /\b(?:window\.|document\b|globalThis\b|localStorage\b|navigator\.|process\.|require\(|Buffer\b|className\b|dataSet\b|innerHTML|onClick\b)|var\(--|\d(?:rem|px|vh|vw)\b|<(?:[a-z][a-z0-9]*)[\s>]/;
const withoutComments = (text) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

test('each layer uses only what it may: the screens know no DOM, no Electron and no Node.js', () => {
  const src = path.join(APP, 'src');
  assert.deepEqual(readdirSync(src).sort(), [...Object.keys(LAYERS), 'data'].sort());
  for (const [layer, { folders, packages }] of Object.entries(LAYERS)) {
    const files = sources(path.join(src, layer));
    assert.ok(files.length > 0, layer);
    for (const file of files) for (const name of imports(file)) {
      const fine = name.startsWith('.') ? folders.includes(path.relative(src, path.resolve(path.dirname(file), name)).split(path.sep)[0]) : packages.some((p) => (p.endsWith(':') ? name.startsWith(p) : name === p));
      assert.ok(fine, `${path.relative(src, file)} may not import ${name}`);
    }
  }
});

test('the logic and the screens name nothing that only a browser, Electron or Node.js has', () => {
  for (const wrong of ['window.foundry', 'document.title', 'process.env', '<div>', "color: 'var(--x)'", "'2rem'", 'className="x"']) assert.match(wrong, FOREIGN);
  for (const layer of ['core', 'locales', 'ui']) for (const file of sources(path.join(APP, 'src', layer))) assert.doesNotMatch(withoutComments(readFileSync(file, 'utf8')), FOREIGN, file);
});

test('how things look is in the theme only: a new design changes no screen and no logic', () => {
  const NUMBER = /\b(?:gap|margin\w*|padding\w*|\w*[wW]idth|\w*[hH]eight|fontSize|borderRadius|flex\w*|top|left):\s*['\d-]|#[0-9a-f]{3,8}\b/;
  assert.match("style={{ width: '100%' }}", NUMBER);
  const ui = path.join(APP, 'src', 'ui');
  for (const file of sources(ui)) {
    const name = path.basename(file);
    const text = withoutComments(readFileSync(file, 'utf8'));
    if (!['theme.mjs', 'colours.mjs'].includes(name)) assert.doesNotMatch(text, NUMBER, name);
    if (name === 'app.jsx' || name.endsWith('-screen.jsx')) assert.doesNotMatch(text, /\bstyles?\b|\bcolour\(/, name);
    if (name !== 'theme.mjs') assert.doesNotMatch(text, /StyleSheet|colours\.mjs/, name);
  }
});

test('nothing is installed at run time: what the window needs is built into it', () => {
  assert.equal(JSON.parse(readFileSync(path.join(APP, 'package.json'), 'utf8')).dependencies, undefined);
});

test('only the approvals module can call the function that decides', () => {
  const callers = sources(path.join(APP, 'src')).filter((f) => /\bdecide\(\{/.test(readFileSync(f, 'utf8'))).map((f) => path.basename(f));
  assert.deepEqual(callers.sort(), ['approvals.mjs', 'demo-cycle.mjs']);
});

test('nothing is started through a shell, and the window never parses HTML', () => {
  for (const file of sources(path.join(APP, 'src'))) {
    const text = readFileSync(file, 'utf8');
    assert.doesNotMatch(text, /shell:\s*true|(?<!\.)\bexec\(|execSync|\beval\(|new Function/, file);
    if (/[\\/](?:ui|web)[\\/]/.test(file)) assert.doesNotMatch(text, /dangerouslySetInnerHTML|innerHTML|outerHTML|insertAdjacentHTML|document\.write/, file);
  }
});

test('the app listens on no port and answers no link', () => {
  for (const file of sources(path.join(APP, 'src'))) assert.doesNotMatch(readFileSync(file, 'utf8'), /setAsDefaultProtocolClient|open-url|createServer|\.listen\(/, file);
});
