/**
 * `--path`: a directory that is not (yet) part of this machine's configuration, such as a
 * repository just cloned or a plugin not yet installed. Nothing outside it is read.
 */
import fs from 'node:fs';
import path from 'node:path';
import { walk, readBounded } from './safe-fs.mjs';
import { settingsFile, mcpFile, instructionFile, foundryConfig, readJson, readText, guarded } from './sources.mjs';
import { judgeHooks } from './commands.mjs';
import { judgeMcp } from './mcp.mjs';
import { analyseScript, isBinary } from './scripts.mjs';
import { scanSecrets } from './secrets-scan.mjs';
import { dependencyFile, isManifest } from './dependencies.mjs';
import { EXAMPLE_ROOTS } from './limits.mjs';

const SCRIPT = /\.(mjs|cjs|js|ts|sh|bash|zsh|py|rb|pl|php|ps1|cmd|bat)$/i;
const BINARY_EXT = /\.(exe|dll|so|dylib|node|wasm|jar|pyc)$/i;
const NAMED_DIRS = new Set(['skills', 'agents', 'commands', '.claude']);
const CONFIG_PATHS = ['.claude/settings.json', '.claude/settings.local.json', '.mcp.json'];
const parentOf = (rel) => rel.split('/').slice(0, -1).join('/');
const under = (dir, rel) => dir === '' || rel.startsWith(`${dir}/`);

/** The directories of the tree that are plugins or skills. */
function assetRoots(files) {
  const roots = new Set();
  for (const f of files) {
    if (/(^|\/)\.claude-plugin\/plugin\.json$/.test(f)) roots.add(parentOf(parentOf(f)));
    else if (/(^|\/)SKILL\.md$/.test(f)) roots.add(parentOf(f));
    else if (/(^|\/)hooks\/hooks\.json$/.test(f)) roots.add(parentOf(parentOf(f)));
  }
  return [...roots];
}

/** Where a file sits: running when the tree is opened, shipped as plugin content, or an example. */
function placeOf(ctx, rel, candidate) {
  const parts = rel.split('/');
  if (parts[0] === '.claude' || parts.length === 1 && /^(CLAUDE(\.local)?\.md|AGENTS\.md|\.mcp\.json)$/.test(rel) || parts[0] === '.foundry') {
    const local = /\.local\.(json|md)$/.test(rel);
    return { layer: local ? 'local' : 'project', path: rel, sourceKind: local ? 'project-local' : 'active' };
  }
  // In a plugin or skill being judged, nothing is discounted: its own instructions can run any of it.
  const roots = candidate ? [] : parts.slice(0, -1).filter((p, i) => !NAMED_DIRS.has(parts[i - 1]) && ctx.exampleRoots.includes(p));
  const sourceKind = roots.length === 0 ? 'plugin-manifest' : /^template/.test(roots[0]) ? 'template' : 'docs-example';
  return { layer: 'plugin', path: rel, sourceKind };
}

const isInstruction = (rel, skillDirs) => /\.(md|markdown|mdc)$/i.test(rel) && (
  /(^|\/)(CLAUDE(\.local)?|AGENTS|SKILL)\.md$/.test(rel) || /(^|\/)(\.claude|skills|agents|commands|output-styles|rules)\//.test(rel)
  || /(^|\/)\.foundry\/memory\//.test(rel) || skillDirs.some((d) => under(d, rel)));

function manifest(ctx, base, rel, at, pluginRoot) {
  const json = readJson(ctx, path.join(base, rel), base, at);
  if (!json) return;
  const dirs = { base, pluginRoot, home: null };
  for (const key of ['hooks', 'mcpServers']) {
    for (const value of [json[key]].flat()) {
      if (value && typeof value === 'object') (key === 'hooks' ? judgeHooks(ctx, value.hooks ?? value, at, dirs) : judgeMcp(ctx, value, at));
      else if (typeof value === 'string') {
        const extra = readJson(ctx, path.resolve(pluginRoot, value), base, { ...at, path: value });
        if (!extra) ctx.cnm(at, `the ${key} file named by the manifest was not read`);
        else if (key === 'hooks') judgeHooks(ctx, extra.hooks ?? extra, at, dirs);
        else judgeMcp(ctx, extra.mcpServers ?? extra, at);
      }
    }
  }
}

/** One file of the tree, by what it is. */
function judgeFile(ctx, base, rel, info) {
  const file = path.join(base, rel);
  const at = placeOf(ctx, rel, info.candidate);
  const owner = info.roots.filter((r) => under(r, rel)).sort((a, b) => b.length - a.length)[0];
  const pluginRoot = path.join(base, owner ?? '');
  const dirs = { base, pluginRoot, projectDir: at.layer === 'plugin' ? null : base, home: null };
  if (/(^|\/)\.claude\/settings(\.local)?\.json$/.test(rel)) return settingsFile(ctx, file, base, at, { ...dirs, projectDir: path.join(base, parentOf(parentOf(rel))) });
  if (/(^|\/)\.mcp\.json$/.test(rel)) return mcpFile(ctx, file, base, at);
  if (/(^|\/)hooks\/hooks\.json$/.test(rel)) {
    const json = readJson(ctx, file, base, at);
    return json && judgeHooks(ctx, json.hooks ?? json, at, { ...dirs, pluginRoot: path.join(base, parentOf(parentOf(rel))) });
  }
  if (/(^|\/)\.claude-plugin\/plugin\.json$/.test(rel)) return manifest(ctx, base, rel, at, path.join(base, parentOf(parentOf(rel))));
  if (rel === '.foundry/config.json') return foundryConfig(ctx, file, base, at);
  if (isInstruction(rel, info.skillDirs)) return instructionFile(ctx, file, base, at);
  if (owner !== undefined && isManifest(rel)) return dependencyFile(ctx, base, rel, at, info.files);
  return judgeOther(ctx, base, rel, at, owner);
}

function judgeOther(ctx, base, rel, at, owner) {
  const file = path.join(base, rel);
  const area = owner !== undefined || /(^|\/)(\.claude|hooks)\//.test(rel);
  if (!area) return undefined;
  const r = readBounded(file, base);
  if (r.status !== 'ok') return ctx.cnm(at, r.reason ?? 'disappeared during the scan');
  if (isBinary(r.buffer)) {
    const executable = BINARY_EXT.test(rel) || (ctx.platform !== 'win32' && (r.mode & 0o111));
    return executable ? ctx.add('opaque-executable', at, { key: rel }) : undefined;
  }
  if (SCRIPT.test(rel) || r.buffer.subarray(0, 2).toString() === '#!') return analyseScript(ctx, file, base, at);
  const text = readText(ctx, file, base, at);
  return text === null ? undefined : scanSecrets(ctx, text, at);
}

export function scanTree(ctx, target) {
  const base = fs.realpathSync(target);
  const { files, links, gaps } = walk(base);
  const roots = assetRoots(files);
  const candidate = roots.includes('') || fs.existsSync(path.join(base, '.claude-plugin', 'plugin.json'));
  const info = { files, roots, candidate, skillDirs: files.filter((f) => /(^|\/)SKILL\.md$/.test(f)).map(parentOf) };
  for (const link of links) if (link.escapes) ctx.add('link-escapes-tree', placeOf(ctx, link.rel, candidate), { key: link.rel });
  for (const gap of gaps) {
    if (gap.vendored && !candidate) ctx.note(`${gap.path}: ${gap.reason}`);
    else ctx.cnm({ layer: 'plugin', path: gap.path }, gap.reason);
  }
  // A directory sitting where a configuration file is read from is unreadable, not absent.
  for (const rel of CONFIG_PATHS) {
    if (fs.existsSync(path.join(base, rel)) && fs.statSync(path.join(base, rel)).isDirectory()) ctx.cnm(placeOf(ctx, rel, candidate), 'is not a regular file');
  }
  for (const rel of files) guarded(ctx, placeOf(ctx, rel, candidate), () => judgeFile(ctx, base, rel, info));
  return { candidate };
}
