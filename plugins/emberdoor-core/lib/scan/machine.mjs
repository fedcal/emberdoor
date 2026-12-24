/** The layers in force on this machine: user, project, local and enabled plugins. */
import fs from 'node:fs';
import path from 'node:path';
import { walk, toPosix, inside } from './safe-fs.mjs';
import { settingsFile, mcpFile, instructionFile, emberdoorConfig, readJson, guarded } from './sources.mjs';
import { judgeOtherFile } from './scripts.mjs';
import { declared, serversAndHooks } from './components.mjs';
import { judgeHooks } from './commands.mjs';
import { judgeMcp } from './mcp.mjs';
import { judgeMarketplaces } from './marketplaces.mjs';
import { safe } from './safe-text.mjs';
import { LIMITS } from './limits.mjs';
import { stateBases } from '../state-folders.mjs';
import { isOwnPluginKey, pluginAliases } from '../names.mjs';

const ASSET_DIRS = ['rules', 'agents', 'skills', 'commands', 'output-styles'];

/**
 * Everything under a configuration directory: Markdown as instructions, the rest as files a
 * configuration can run. Links that leave `base` are reported, not followed.
 */
function assetsUnder(ctx, dir, base, layer, sourceKind, prefix) {
  if (!fs.existsSync(dir)) return;
  const at = (rel) => ({ layer, sourceKind, path: `${prefix}${rel}` });
  if (!inside(fs.realpathSync(base), fs.realpathSync(dir))) {
    ctx.add('link-escapes-tree', at(''), { key: prefix });
    ctx.cnm(at(''), 'a link leads out of the tree; not followed');
    return;
  }
  if (fs.statSync(dir).isFile()) { instructionFile(ctx, dir, base, at('')); return; }
  const { files, links, gaps } = walk(dir, base);
  for (const gap of gaps) ctx.cnm(at(gap.path), gap.reason);
  for (const link of links) { ctx.add('link-escapes-tree', at(link.rel), { key: link.rel }); ctx.cnm(at(link.rel), 'a link leads out of the tree or nowhere; not followed'); }
  for (const rel of files) {
    const file = path.join(dir, rel);
    guarded(ctx, at(rel), () => (/\.(md|markdown|mdc)$/i.test(rel) ? instructionFile(ctx, file, base, at(rel)) : judgeOtherFile(ctx, file, base, at(rel), rel)));
  }
}

function projectLayers(ctx) {
  const root = ctx.root;
  const project = { layer: 'project', sourceKind: 'active' };
  const local = { layer: 'local', sourceKind: 'project-local' };
  const dirs = { base: root, projectDir: root, home: ctx.home };
  for (const [name, rel] of [['project', 'settings.json'], ['local', 'settings.local.json']]) {
    if (!fs.existsSync(path.join(root, '.claude', rel))) ctx.layer(name, `.claude/${rel}`, 'absent');
  }
  const shared = settingsFile(ctx, path.join(root, '.claude', 'settings.json'), root, { ...project, path: '.claude/settings.json' }, dirs);
  const mine = settingsFile(ctx, path.join(root, '.claude', 'settings.local.json'), root, { ...local, path: '.claude/settings.local.json' }, dirs);
  mcpFile(ctx, path.join(root, '.mcp.json'), root, { ...project, path: '.mcp.json' });
  instructionFile(ctx, path.join(root, 'CLAUDE.md'), root, { ...project, path: 'CLAUDE.md' });
  instructionFile(ctx, path.join(root, 'CLAUDE.local.md'), root, { ...local, path: 'CLAUDE.local.md' });
  for (const name of ASSET_DIRS) assetsUnder(ctx, path.join(root, '.claude', name), root, 'project', 'active', `.claude/${name}/`);
  const state = stateBases(root).map((base) => path.basename(base));
  for (const name of state) assetsUnder(ctx, path.join(root, name, 'memory'), root, 'project', 'active', `${name}/memory/`);
  if (fs.existsSync(path.join(root, '.claude-plugin', 'marketplace.json'))) ctx.note('.claude-plugin/marketplace.json: scan the plugins it lists with --path');
  for (const name of state) emberdoorConfig(ctx, path.join(root, name, 'config.json'), root, { ...project, path: `${name}/config.json` });
  return [shared, mine];
}

function userLayer(ctx) {
  const at = { layer: 'user', sourceKind: 'active' };
  const home = ctx.home;
  const claude = path.join(home, '.claude');
  const dirs = { base: home, projectDir: ctx.root, home, prefix: '~/' };
  if (!fs.existsSync(path.join(claude, 'settings.json'))) ctx.layer('user', '~/.claude/settings.json', 'absent');
  const settings = settingsFile(ctx, path.join(claude, 'settings.json'), home, { ...at, path: '~/.claude/settings.json' }, dirs);
  instructionFile(ctx, path.join(claude, 'CLAUDE.md'), home, { ...at, path: '~/.claude/CLAUDE.md' });
  for (const name of ASSET_DIRS) assetsUnder(ctx, path.join(claude, name), home, 'user', 'active', `~/.claude/${name}/`);
  const state = readJson(ctx, path.join(home, '.claude.json'), home, { ...at, path: '~/.claude.json' }, { max: LIMITS.stateBytes, secrets: false });
  if (state) ctx.judged += state.mcpServers || state.projects?.[ctx.root]?.mcpServers ? 1 : 0;
  judgeMcp(ctx, state?.mcpServers, { ...at, path: '~/.claude.json' }, { search: true });
  judgeMcp(ctx, state?.projects?.[ctx.root]?.mcpServers, { layer: 'local', sourceKind: 'project-local', path: '~/.claude.json' }, { search: true });
  return settings;
}

function pluginLayer(ctx, name, install) {
  const layer = `plugin:${name}`;
  const at = (p) => ({ layer, sourceKind: 'plugin-installed', path: `${layer}/${p}` });
  if (!fs.existsSync(install)) { ctx.cnm(at(''), 'the installed plugin directory does not exist'); return; }
  const base = fs.realpathSync(install);
  const dirs = { base, pluginRoot: base, projectDir: ctx.root, home: ctx.home, prefix: `${layer}/` };
  const hooks = readJson(ctx, path.join(base, 'hooks', 'hooks.json'), base, at('hooks/hooks.json'));
  judgeHooks(ctx, hooks?.hooks, at('hooks/hooks.json'), dirs);
  mcpFile(ctx, path.join(base, '.mcp.json'), base, at('.mcp.json'), dirs);
  const manifestAt = at('.claude-plugin/plugin.json');
  const manifest = readJson(ctx, path.join(base, '.claude-plugin', 'plugin.json'), base, manifestAt);
  if (manifest) serversAndHooks(ctx, manifest, base, manifestAt, base, ctx.root);
  const { components } = declared(ctx, base, fs.existsSync(path.join(base, '.claude-plugin', 'plugin.json')) ? ['.claude-plugin/plugin.json'] : [], (rel) => at(rel));
  for (const dir of new Set([...ASSET_DIRS, 'workflows', 'hooks', ...components])) {
    assetsUnder(ctx, path.join(base, dir), base, layer, 'plugin-installed', `${layer}/${dir}${/\.\w+$/.test(dir) ? '' : '/'}`);
  }
}

/** An enabled plugin as the registry may spell it: one of ours under each of its names, in the same marketplace. */
function spellings(key) {
  if (!isOwnPluginKey(key)) return [key];
  const [plugin, marketplace] = key.split('@');
  return [key, ...pluginAliases(plugin).map((name) => `${name}@${marketplace}`)];
}

/** Installed plugins that are enabled by the merged `enabledPlugins`, later layers winning. */
function plugins(ctx, settingsLayers) {
  const dir = path.join(ctx.home, '.claude', 'plugins');
  const at = (p) => ({ layer: 'user', sourceKind: 'active', path: `~/.claude/plugins/${p}` });
  const known = readJson(ctx, path.join(dir, 'known_marketplaces.json'), ctx.home, at('known_marketplaces.json'));
  judgeMarketplaces(ctx, known, at('known_marketplaces.json'));
  const installed = readJson(ctx, path.join(dir, 'installed_plugins.json'), ctx.home, at('installed_plugins.json'));
  const enabled = Object.assign({}, ...settingsLayers.map((s) => s?.enabledPlugins ?? {}));
  const installOf = (key) => [installed?.plugins?.[key]].flat().filter(Boolean)
    .find((e) => !e.projectPath || path.resolve(e.projectPath) === ctx.root);
  // Every installed copy that may be the one that runs is read, unless it is switched off by its own name.
  const running = Object.entries(enabled).filter(([, on]) => on === true).flatMap(([key]) => {
    const copies = spellings(key).filter((k) => installOf(k)?.installPath && enabled[k] !== false);
    return copies.length ? copies : [key];
  });
  for (const key of [...new Set(running)].sort()) {
    const name = safe(key.split('@')[0], 60);
    const entry = installOf(key);
    if (!entry?.installPath) ctx.cnm({ layer: `plugin:${name}`, path: name }, 'enabled, but no installed copy was found');
    else pluginLayer(ctx, name, path.resolve(entry.installPath));
  }
}

export function scanMachine(ctx, scope) {
  ctx.machine = true;
  const layers = [];
  const machine = { layer: 'user', path: '~/.claude' };
  if (scope !== 'project') layers.push(guarded(ctx, machine, () => userLayer(ctx)));
  if (scope !== 'user') layers.push(...(guarded(ctx, { layer: 'project', path: '.claude' }, () => projectLayers(ctx)) ?? []));
  if (scope !== 'project') guarded(ctx, machine, () => plugins(ctx, layers));
}
