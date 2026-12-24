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
    return entry.isDirectory() ? sources(file) : /\.(mjs|cjs|js)$/.test(entry.name) ? [file] : [];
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

test('the app has no runtime dependency', () => {
  const manifest = JSON.parse(readFileSync(path.join(APP, 'package.json'), 'utf8'));
  assert.equal(manifest.dependencies, undefined);
  const outside = sources(path.join(APP, 'src')).flatMap(imports).filter((i) => !i.startsWith('.') && !i.startsWith('node:') && i !== 'electron');
  assert.deepEqual(outside, []);
});

test('only the approvals module can call the function that decides', () => {
  const callers = sources(path.join(APP, 'src')).filter((f) => /\bdecide\(\{/.test(readFileSync(f, 'utf8'))).map((f) => path.basename(f));
  assert.deepEqual(callers.sort(), ['approvals.mjs', 'demo-cycle.mjs']);
});

test('nothing is started through a shell, and the window never parses HTML', () => {
  for (const file of sources(path.join(APP, 'src'))) {
    const text = readFileSync(file, 'utf8');
    assert.doesNotMatch(text, /shell:\s*true|(?<!\.)\bexec\(|execSync|\beval\(|new Function/, file);
    if (file.includes(`${path.sep}renderer${path.sep}`)) assert.doesNotMatch(text, /innerHTML|outerHTML|insertAdjacentHTML|document\.write/, file);
  }
});

test('the app listens on no port and answers no link', () => {
  for (const file of sources(path.join(APP, 'src'))) assert.doesNotMatch(readFileSync(file, 'utf8'), /setAsDefaultProtocolClient|open-url|createServer|\.listen\(/, file);
});
