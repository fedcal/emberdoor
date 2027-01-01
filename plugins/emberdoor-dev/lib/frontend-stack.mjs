#!/usr/bin/env node
// Emberdoor: which frontend stack does a folder hold? Read from its package.json files and its file names.
// Apache-2.0. Node >= 22, standard library only.
//
// Usage: node frontend-stack.mjs [folder]     prints one line for each stack found, with its evidence
//
// `notes` names the page of this plugin that holds what is true for one stack only. A stack with no page has none, and
// then only what holds everywhere applies: never read the page of another stack instead.
//
// Exit codes: 0 found, 2 no frontend stack was recognised.

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { startedDirectly } from './entry.mjs';

const PLUGIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const BY_PACKAGE = [['angular', '@angular/core'], ['react', 'react'], ['vue', 'vue'], ['svelte', 'svelte'], ['astro', 'astro'], ['solid', 'solid-js'], ['preact', 'preact']];
const BY_FILE = [['vue', /\.vue$/], ['svelte', /\.svelte$/], ['astro', /\.astro$/], ['server templates', /\.(blade\.php|twig|jinja2?|j2|erb|haml|cshtml|razor|jsp|ftl|hbs|ejs|njk)$|(^|\/)templates\/.*\.html$/], ['html', /\.html?$/]];
// Folders whose name starts with a dot are not source: tools keep copies of whole repositories there.
const SKIP = new Set(['node_modules', 'dist', 'build', 'coverage', 'vendor', 'out', 'fixtures', '__fixtures__']);
const MAX_FILES = 20_000;

function walk(root) {
  const out = [];
  const todo = [''];
  while (todo.length && out.length < MAX_FILES) {
    const dir = todo.shift();   // the folders near the root first: that is where a project says what it is
    let entries;
    try { entries = fs.readdirSync(path.join(root, dir), { withFileTypes: true }); } catch { continue; }
    for (const e of entries) {
      const rel = dir ? `${dir}/${e.name}` : e.name;
      if (e.isDirectory()) { if (!SKIP.has(e.name) && !e.name.startsWith('.')) todo.push(rel); } else if (e.isFile()) out.push(rel);
    }
  }
  return out;
}

/** `[{ stack, evidence, notes }]`. Plain HTML counts only when nothing else was found. */
export function frontendStacks(root) {
  const files = walk(root);
  const found = new Map();
  for (const file of files.filter((f) => path.basename(f) === 'package.json')) {
    let pkg;
    try { pkg = JSON.parse(fs.readFileSync(path.join(root, file), 'utf8')); } catch { continue; }
    const all = { ...pkg.dependencies, ...pkg.devDependencies, ...pkg.peerDependencies };
    for (const [stack, name] of BY_PACKAGE) if (all[name] && !found.has(stack)) found.set(stack, `${file} depends on ${name}`);
  }
  for (const [stack, re] of BY_FILE) {
    if (found.has(stack) || (stack === 'html' && found.size)) continue;
    const file = files.find((f) => re.test(f));
    if (file) found.set(stack, file);
  }
  return [...found].map(([stack, evidence]) => ({ stack, evidence, notes: notesFor(stack) }));
}

function notesFor(stack) {
  const dir = path.join(PLUGIN, 'references', 'frontend');
  const file = `${stack.replace(/\s+/g, '-')}.md`;
  return fs.existsSync(path.join(dir, file)) ? path.join(dir, file) : null;
}

if (startedDirectly(import.meta.url)) {
  const found = frontendStacks(path.resolve(process.argv[2] ?? '.'));
  found.forEach((s) => console.log(`${s.stack}  (${s.evidence})  ${s.notes ? `read ${s.notes}` : 'no page of its own: only what holds for every stack applies'}`));
  if (!found.length) { console.error('no frontend stack was recognised'); process.exitCode = 2; }
}
