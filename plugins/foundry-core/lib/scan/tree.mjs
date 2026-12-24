/**
 * `--path`: a directory that is not (yet) part of this machine's configuration, such as a
 * repository just cloned or a plugin not yet installed. Nothing outside it is read.
 */
import fs from 'node:fs';
import path from 'node:path';
import { walk } from './safe-fs.mjs';
import { settingsFile, mcpFile, instructionFile, foundryConfig, readJson, guarded } from './sources.mjs';
import { judgeHooks } from './commands.mjs';
import { declared, serversAndHooks, judgeLsp, judgeMonitors } from './components.mjs';
import { judgeOtherFile } from './scripts.mjs';
import { dependencyFile, isManifest, setupScript } from './dependencies.mjs';
import { EXAMPLE_ROOTS } from './limits.mjs';

const NAMED_DIRS = new Set(['skills', 'agents', 'commands', '.claude']);
const CONFIG_PATHS = ['.claude/settings.json', '.claude/settings.local.json', '.mcp.json'];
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
  if (/^\.(claude|foundry)(\/|$)/.test(lower) || (parts.length === 1 && /^(claude(\.local)?\.md|agents\.md|\.mcp\.json)$/.test(lower))) {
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
  || /(^|\/)\.foundry\/memory\//i.test(rel) || info.skillDirs.some((d) => under(d, rel)) || info.components.some((c) => under(c, rel)));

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
  if (rel.toLowerCase() === '.foundry/config.json') return foundryConfig(ctx, file, base, at);
  if (isInstruction(rel, info)) return instructionFile(ctx, file, base, at);
  if (owner !== undefined && isManifest(rel)) return dependencyFile(ctx, base, rel, at, info.files);
  const area = owner !== undefined || /(^|\/)(\.claude|hooks)\//i.test(rel) || info.components.some((c) => under(c, rel));
  if (!area) return undefined;
  if (/(^|\/)setup\.py$/i.test(rel)) setupScript(ctx, base, rel, at);
  return judgeOtherFile(ctx, file, base, at, rel);
}

export function scanTree(ctx, target) {
  const base = fs.realpathSync(target);
  const { files, links, gaps } = walk(base);
  const roots = assetRoots(files);
  const candidate = roots.includes('') || fs.existsSync(path.join(base, '.claude-plugin', 'plugin.json'));
  const info = { files, roots, candidate, plugins: [], components: [], skillDirs: files.filter((f) => /(^|\/)SKILL\.md$/i.test(f)).map(parentOf) };
  Object.assign(info, declared(ctx, base, files, (rel) => placeOf(ctx, rel, info)));
  for (const link of links) {
    const at = placeOf(ctx, link.rel, info);
    ctx.add('link-escapes-tree', at, { key: link.rel, content: link.rel });
    ctx.cnm(at, 'a link leads out of the tree or nowhere; not followed');
  }
  for (const gap of gaps) {
    if (gap.vendored && !candidate) ctx.note(`${gap.path}: ${gap.reason}`);
    else ctx.cnm({ layer: 'plugin', path: gap.path }, gap.reason);
  }
  // A directory sitting where a configuration file is read from is unreadable, not absent.
  for (const rel of CONFIG_PATHS) {
    if (fs.existsSync(path.join(base, rel)) && fs.statSync(path.join(base, rel)).isDirectory()) ctx.cnm(placeOf(ctx, rel, info), 'is not a regular file');
  }
  for (const rel of files) guarded(ctx, placeOf(ctx, rel, info), () => judgeFile(ctx, base, rel, info));
  return { candidate };
}
