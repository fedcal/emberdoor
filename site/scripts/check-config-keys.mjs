#!/usr/bin/env node
/**
 * Documentation against the key registry (ROADMAP M95): the configuration reference names every
 * key the registry holds, and names no key the registry does not hold.
 *
 * The registry is the kernel's dotted leaves (plugins/emberdoor-core/lib/config-keys.mjs), the
 * reserved `locks` key, and every `namespace.key` a plugin declares in its data/config-keys.json.
 * The pages are reference/configuration.md in every locale.
 *
 *   undocumented   a registry key whose full dotted name appears in no code span of the page
 *   unknown        a documented key the registry does not hold: a key in the first column of the
 *                  key tables, a `### key` heading, or any code span that starts with a registry
 *                  namespace (`connectors.…`, `business.…`) and is neither a key nor a prefix of one
 *
 * Exit 0 clean, 1 at least one violation, 2 could-not-measure (a page or a declaration that cannot
 * be read: nothing was compared, so nothing is reported as clean).
 *
 *   node site/scripts/check-config-keys.mjs [--page <file> ...] [--plugins-dir <dir>]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startedDirectly } from '../../scripts/lib/entry.mjs';

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO = path.resolve(SITE, '..');
const core = (rel) => pathToFileURL(path.join(REPO, 'plugins', 'emberdoor-core', 'lib', rel)).href;

function parseArgs(argv) {
  const out = { pages: [], pluginsDir: path.join(REPO, 'plugins') };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--page' && argv[i + 1]) out.pages.push(path.resolve(argv[++i]));
    else if (argv[i] === '--plugins-dir' && argv[i + 1]) out.pluginsDir = path.resolve(argv[++i]);
    else throw Object.assign(new Error(`unknown or incomplete option ${argv[i]}`), { usage: true });
  }
  if (!out.pages.length) {
    const docs = path.join(SITE, 'src', 'content', 'docs');
    out.pages = fs.readdirSync(docs, { withFileTypes: true }).filter((e) => e.isDirectory())
      .map((e) => path.join(docs, e.name, 'reference', 'configuration.md')).filter((f) => fs.existsSync(f));
    if (!out.pages.length) throw new Error(`no reference/configuration.md under ${docs}`);
  }
  return out;
}

const KEY = /^[A-Za-z][A-Za-z0-9]*(?:\.[A-Za-z][A-Za-z0-9]*)*$/;

/** Every code span of a page, and the spans that claim to be a key (table first column, `###` heading). */
export function pageKeys(text) {
  const spans = new Set();
  for (const m of text.matchAll(/`([^`\n]+)`/g)) if (KEY.test(m[1])) spans.add(m[1]);
  const claimed = new Set();
  for (const m of text.matchAll(/^###\s+`([^`\n]+)`/gm)) if (KEY.test(m[1])) claimed.add(m[1]);
  // The key tables are the generated blocks `keys` and `pluginKeys`: first column of each row.
  for (const block of text.matchAll(/<!-- gen:(?:keys|pluginKeys) -->([\s\S]*?)<!-- \/gen:(?:keys|pluginKeys) -->/g)) {
    for (const m of block[1].matchAll(/^\|\s*`([^`\n]+)`\s*\|/gm)) if (KEY.test(m[1])) claimed.add(m[1]);
  }
  return { spans, claimed };
}

/** Compare one page with the registry: `{ undocumented: [], unknown: [] }`. */
export function compare(text, registryKeys) {
  const { spans, claimed } = pageKeys(text);
  const keys = new Set(registryKeys);
  const namespaces = new Set(registryKeys.filter((k) => k.includes('.')).map((k) => k.split('.')[0]));
  const known = (k) => keys.has(k) || registryKeys.some((r) => r.startsWith(`${k}.`));
  const undocumented = registryKeys.filter((k) => !spans.has(k));
  const suspects = new Set([...claimed, ...[...spans].filter((s) => s.includes('.') && namespaces.has(s.split('.')[0]))]);
  const unknown = [...suspects].filter((k) => !known(k)).sort();
  return { undocumented, unknown };
}

async function main() {
  let opt;
  try { opt = parseArgs(process.argv.slice(2)); } catch (err) {
    console.error(`could-not-measure: ${err.message}`);
    return 2;
  }
  let registryKeys;
  try {
    const { KERNEL_KEYS, LOCKS_KEY, pluginKeyEntries } = await import(core('config-keys.mjs'));
    const { loadPluginConfigKeys } = await import(core('plugin-config.mjs'));
    const { KERNEL_CONFIG_KEYS } = await import(core('emberdoor.mjs'));
    const owned = loadPluginConfigKeys({ pluginsDir: opt.pluginsDir, enabled: null, reserved: KERNEL_CONFIG_KEYS });
    if (owned.problems.length) {
      for (const p of owned.problems) console.error(`could-not-measure: ${p.plugin}: ${p.file} ${p.message}`);
      return 2;
    }
    const declarations = Object.entries(owned.namespaces).map(([namespace, d]) => ({ namespace, keys: d.keys }));
    registryKeys = [...KERNEL_KEYS.map((e) => e.key), LOCKS_KEY, ...pluginKeyEntries(declarations).map((e) => e.key)];
  } catch (err) {
    console.error(`could-not-measure: the key registry could not be loaded (${err.code || err.message})`);
    return 2;
  }
  let violations = 0;
  for (const page of opt.pages) {
    let text;
    try { text = fs.readFileSync(page, 'utf8'); } catch (err) {
      console.error(`could-not-measure: cannot read ${page} (${err.code})`);
      return 2;
    }
    const rel = path.relative(REPO, page).split(path.sep).join('/');
    const { undocumented, unknown } = compare(text, registryKeys);
    for (const k of undocumented) console.error(`${rel}: registry key \`${k}\` is not documented on this page`);
    for (const k of unknown) console.error(`${rel}: \`${k}\` is documented, but the key registry does not hold it`);
    violations += undocumented.length + unknown.length;
  }
  if (violations) {
    console.error(`check-config-keys: ${violations} violation(s) in ${opt.pages.length} page(s) against ${registryKeys.length} registry keys`);
    return 1;
  }
  console.log(`check-config-keys: ${registryKeys.length} registry keys documented in ${opt.pages.length} page(s), no page documents a key the registry does not hold`);
  return 0;
}

if (startedDirectly(import.meta.url)) process.exitCode = await main();
