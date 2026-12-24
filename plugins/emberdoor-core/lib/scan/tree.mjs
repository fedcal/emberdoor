/**
 * `--path`: a directory that is not (yet) part of this machine's configuration, such as a
 * repository just cloned or a plugin not yet installed. Nothing outside it is read.
 */
import fs from 'node:fs';
import path from 'node:path';
import { walk, inside, decode, readBounded } from './safe-fs.mjs';
import { startFile, endFile, tick, TimeUp } from './clock.mjs';
import { settingsFile, mcpFile, instructionFile, emberdoorConfig, readJson, guarded } from './sources.mjs';
import { judgeHooks } from './commands.mjs';
import { declared, serversAndHooks, judgeLsp, judgeMonitors } from './components.mjs';
import { judgeOtherFile } from './scripts.mjs';
import { dependencyFile, isManifest, setupScript } from './dependencies.mjs';
import { EXAMPLE_ROOTS, LIMITS } from './limits.mjs';
import { PRODUCT_NAMES, STATE_DIRS } from '../names.mjs';

const NAMED_DIRS = new Set(['skills', 'agents', 'commands', '.claude']);
const CONFIG_PATHS = ['.claude/settings.json', '.claude/settings.local.json', '.mcp.json'];
// The project state folder under every name the product has had (names.mjs).
const IN_FORCE = new RegExp(`^\\.(claude|${PRODUCT_NAMES.join('|')})(/|$)`);
const MEMORY = new RegExp(`(^|/)\\.(${PRODUCT_NAMES.join('|')})/memory/`, 'i');
const STATE_CONFIGS = STATE_DIRS.map((dir) => `${dir}/config.json`);
const parentOf = (rel) => rel.split('/').slice(0, -1).join('/');
const under = (dir, rel) => dir === '' || rel === dir || rel.startsWith(`${dir}/`);

/** The directories of the tree that are plugins or skills. */
function assetRoots(files) {
  const roots = new Set();
  for (const f of files) {
    if (/(^|\/)\.claude-plugin\/plugin\.json$/i.test(f)) roots.add(parentOf(parentOf(f)));
    else if (/(^|\/)SKILL\.md$/i.test(f)) roots.add(parentOf(f));
    else if (/(^|\/)hooks\/hooks\.json$/i.test(f)) roots.add(parentOf(parentOf(f)));
  }
  return [...roots];
}

/** Where a file sits: running when the tree is opened, shipped as plugin content, or an example. */
function placeOf(ctx, rel, info) {
  const parts = rel.split('/');
  const lower = rel.toLowerCase();
  if (IN_FORCE.test(lower) || (parts.length === 1 && /^(claude(\.local)?\.md|agents\.md|\.mcp\.json)$/.test(lower))) {
    const local = /\.local\.(json|md)$/.test(lower);
    return { layer: local ? 'local' : 'project', path: rel, sourceKind: local ? 'project-local' : 'active' };
  }
  // In a plugin or skill being judged, nothing is discounted: its own instructions can run any of
  // it. A plugin the marketplace installs is discounted only below its own root, never for it.
  const installed = (info.plugins ?? []).filter((p) => under(p, rel)).sort((a, b) => b.length - a.length)[0];
  const skip = installed ? installed.split('/').length : 0;
  const roots = info.candidate ? [] : parts.slice(0, -1).filter((p, i) => i >= skip && !NAMED_DIRS.has(parts[i - 1]) && ctx.exampleRoots.includes(p));
  const sourceKind = roots.length === 0 ? 'plugin-manifest' : /^template/.test(roots[0]) ? 'template' : 'docs-example';
  return { layer: 'plugin', path: rel, sourceKind };
}

const isInstruction = (rel, info) => /\.(md|markdown|mdc)$/i.test(rel) && (
  /(^|\/)(CLAUDE(\.local)?|AGENTS|SKILL)\.md$/i.test(rel) || /(^|\/)(\.claude|skills|agents|commands|output-styles|rules|workflows)\//i.test(rel)
  || MEMORY.test(rel) || info.skillDirs.some((d) => under(d, rel)) || info.components.some((c) => under(c, rel)));

/** A `.json` file with a role in a plugin: read, judged by that role. True when it had one. */
function configuration(ctx, base, rel, at, info, dirs) {
  const file = path.join(base, rel);
  const json = (judge) => { const v = readJson(ctx, file, base, at); if (v) { ctx.judged += 1; judge(v); } return true; };
  const pluginRoot = path.join(base, parentOf(parentOf(rel)));
  if (/(^|\/)\.claude\/settings(\.local)?\.json$/i.test(rel)) return settingsFile(ctx, file, base, at, { ...dirs, projectDir: pluginRoot }) ?? true;
  if (/(^|\/)\.mcp\.json$/i.test(rel)) return mcpFile(ctx, file, base, at) ?? true;
  if (/(^|\/)hooks\/hooks\.json$/i.test(rel)) return json((v) => judgeHooks(ctx, v.hooks ?? v, at, { ...dirs, pluginRoot }));
  if (/(^|\/)\.claude-plugin\/plugin\.json$/i.test(rel)) return json((v) => serversAndHooks(ctx, v, base, at, pluginRoot));
  if (/(^|\/)\.claude-plugin\/marketplace\.json$/i.test(rel)) return json(() => {});
  if (info.roots.includes(parentOf(rel)) && /(^|\/)\.lsp\.json$/i.test(rel)) return json((v) => judgeLsp(ctx, v, at, dirs));
  if (/(^|\/)monitors\/monitors\.json$/i.test(rel)) return json((v) => judgeMonitors(ctx, v, at, { ...dirs, pluginRoot }));
  return false;
}

/** One file of the tree, by what it is. */
function judgeFile(ctx, base, rel, info) {
  const file = path.join(base, rel);
  const at = placeOf(ctx, rel, info);
  const owner = [...info.roots, ...info.plugins].filter((r) => under(r, rel)).sort((a, b) => b.length - a.length)[0];
  const pluginRoot = path.join(base, owner ?? '');
  const dirs = { base, pluginRoot, projectDir: at.layer === 'plugin' ? null : base, home: null };
  if (configuration(ctx, base, rel, at, info, dirs)) return undefined;
  if (STATE_CONFIGS.includes(rel.toLowerCase())) return emberdoorConfig(ctx, file, base, at);
  if (isInstruction(rel, info)) return instructionFile(ctx, file, base, at);
  if (owner !== undefined && isManifest(rel)) return dependencyFile(ctx, base, rel, at, info.files);
  const area = owner !== undefined || /(^|\/)(\.claude|hooks)\//i.test(rel) || info.components.some((c) => under(c, rel));
  if (!area) return ctx.ledger.notJudged(file, at, 'lies outside the plugin and agent folders and nothing read names it');
  if (/(^|\/)setup\.py$/i.test(rel)) setupScript(ctx, base, rel, at);
  return judgeOtherFile(ctx, file, base, at, rel);
}

/** A submodule that is not checked out: what would arrive in it was not scanned. */
function submodules(ctx, base, rel, at) {
  const r = readBounded(path.join(base, rel), base);
  if (r.status !== 'ok') return;
  for (const m of decode(r.buffer).matchAll(/^[ \t]*path[ \t]*=[ \t]*(\S.{0,500})$/gm)) {
    const dir = path.resolve(base, path.dirname(rel), m[1].trim());
    let empty = true;
    try { empty = !inside(base, dir) || fs.readdirSync(dir).filter((n) => n !== '.git').length === 0; } catch { /* not there */ }
    if (empty) ctx.ledger.notRead(dir, { ...at, path: path.relative(base, dir).split(path.sep).join('/') }, 'is a submodule that is not checked out');
  }
}

export function scanTree(ctx, target) {
  const base = fs.realpathSync(target);
  const { files, links, gaps } = walk(base);
  const roots = assetRoots(files);
  const candidate = roots.includes('') || fs.existsSync(path.join(base, '.claude-plugin', 'plugin.json'));
  const info = { files, roots, candidate, plugins: [], components: [], skillDirs: files.filter((f) => /(^|\/)SKILL\.md$/i.test(f)).map(parentOf) };
  Object.assign(info, declared(ctx, base, files, (rel) => placeOf(ctx, rel, info)));
  const owners = [...roots, ...info.plugins];
  ctx.pluginRootOf = (file) => {
    const found = owners.map((r) => path.join(base, r)).filter((r) => inside(r, file));
    return found.sort((a, b) => b.length - a.length)[0];
  };
  for (const rel of files) ctx.ledger.met(path.join(base, rel), placeOf(ctx, rel, info));
  for (const link of links) {
    const at = placeOf(ctx, link.rel, info);
    ctx.add('link-escapes-tree', at, { key: link.rel, content: link.rel });
    ctx.ledger.notRead(path.join(base, link.rel), at, 'a link leads out of the tree or nowhere; not followed');
  }
  for (const gap of gaps) {
    const at = { layer: 'plugin', path: gap.path };
    const key = gap.path === '.' ? `${base}\0cap` : path.join(base, gap.path);
    // Vendored code of a plugin, the scanned one or one it lists, ships with it.
    const shipped = candidate || owners.some((r) => under(r, gap.path));
    if (gap.vendored && !shipped) { ctx.note(`${gap.path}: ${gap.reason}`); ctx.ledger.notJudged(key, at, gap.reason); }
    else ctx.ledger.notRead(key, at, gap.reason);
  }
  // A directory sitting where a configuration file is read from is unreadable, not absent.
  for (const rel of CONFIG_PATHS) {
    if (fs.existsSync(path.join(base, rel)) && fs.statSync(path.join(base, rel)).isDirectory()) ctx.cnm(placeOf(ctx, rel, info), 'is not a regular file');
  }
  for (const rel of files) {
    const at = placeOf(ctx, rel, info);
    tick();
    startFile(LIMITS.fileTimeMs);
    try {
      if (/(^|\/)\.gitmodules$/.test(rel)) submodules(ctx, base, rel, at);
      guarded(ctx, at, () => judgeFile(ctx, base, rel, info));
    } catch (e) {
      if (!(e instanceof TimeUp) || e.whole) throw e;
      ctx.ledger.notRead(path.join(base, rel), at, 'the time limit for one file ran out');
    } finally {
      endFile();
    }
  }
  return { candidate };
}
