/**
 * `migrate`: bring what a project keeps under a former name of the product, or under the path of a
 * checkout that moved, to the present one. A preview unless --apply is given.
 *
 * Written with --apply, only inside the project and never through a link:
 *   - agent memory folders are renamed; when both names exist, neither is touched;
 *   - a deny or ask rule on something of ours gains a second rule under the present name, and the
 *     old one stays;
 *   - hook and MCP entries of a local install point at this checkout, and the install record
 *     follows; only when run from a source checkout, because a plugin cache path changes with
 *     every version;
 *   - the section the installer wrote in CLAUDE.md, when nobody edited it.
 *
 * Only printed: the state folder under a former name (it keeps working there), allow rules (they widen what runs without asking), the user's and the managed
 * settings (not the project's), and names in the project's gate configuration, overrides and
 * approvals (they decide what is gated, so a person changes them).
 *
 * Exit codes: 0 nothing left to do, 1 something to do or left undone, 2 wrong usage.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PRODUCT_NAMES, STATE_DIRS, idNamed, memoryFolderNamed, ruleNamed } from './names.mjs';
import { confined, readState, recordRel, toPosix } from './install-record.mjs';
import { stateBases, stateFiles, stateName } from './state-folders.mjs';
import {
  currentProduct, hookLocator, instructionsBlock, ownServer, repointHooks, repointRecord, repointServers, rewireInstructions,
} from './own-entries.mjs';
import { managedSettingsDirs, settingsFiles, userSettingsFile } from './renamed-rules.mjs';

const CORE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MEMORY_DIRS = ['agent-memory', 'agent-memory-local'];
const STATE_FILES = ['config.json', 'overrides.json', 'approvals.json'];
const LOCAL_STATE = ['scratch', 'metrics', 'blackboard', 'install-state.json', 'plugin-data'];

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const strings = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);

/** { data } for a JSON object, { absent } or { error }. */
function readObject(file) {
  let raw;
  try { raw = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''); } catch (e) {
    return e.code === 'ENOENT' ? { absent: true } : { error: `cannot be read (${e.code || e.message})` };
  }
  try {
    const data = JSON.parse(raw);
    return isObj(data) ? { data } : { error: 'is not valid: it must hold a JSON object' };
  } catch { return { error: 'is not valid JSON' }; }
}

/** Rules of one kind that need a twin under the present name, without the twins already there. */
function missingRules(permissions, kind, product) {
  const list = strings(permissions?.[kind]);
  return [...new Set(list.map((r) => ruleNamed(product, r)))].filter((r) => !list.includes(r));
}

/* --------------------------------------------------------------------- plan */

function writeStep(ctx, file, text, lines) {
  return {
    lines,
    apply() {
      const safe = confined(ctx.root, file);
      if (!safe.ok) throw new Error(safe.reason);
      fs.writeFileSync(file, text);
    },
  };
}

const json = (data) => `${JSON.stringify(data, null, 2)}\n`;

/** A project file the plan may write: { data }, or an empty result after noting why it cannot. */
function projectObject(ctx, file) {
  const safe = confined(ctx.root, file);
  const read = safe.ok ? readObject(file) : { error: `cannot be used (${safe.reason})` };
  return read.error ? { blocked: [`${toPosix(path.relative(ctx.root, file))} ${read.error}`] } : read;
}

function settingsPlan(ctx, name) {
  const file = path.join(ctx.root, '.claude', name);
  const { data, blocked = [] } = projectObject(ctx, file);
  if (!data) return { blocked };
  const label = `.claude/${name}`;
  const twins = Object.fromEntries(['deny', 'ask'].map((k) => [k, missingRules(data.permissions, k, ctx.product)]));
  const permissions = isObj(data.permissions)
    ? { ...data.permissions, ...Object.fromEntries(Object.entries(twins).filter(([, r]) => r.length).map(([k, r]) => [k, [...data.permissions[k], ...r]])) }
    : data.permissions;
  const moved = ctx.checkout && isObj(data.hooks) ? repointHooks(data.hooks, ctx.locate) : { hooks: data.hooks, changes: [], stale: [] };
  const next = { ...data, ...(permissions === undefined ? {} : { permissions }), ...(data.hooks === undefined ? {} : { hooks: moved.hooks }) };
  const lines = [
    ...Object.entries(twins).flatMap(([k, rules]) => rules.map((r) => `${label}: add ${k} rule ${r}`)),
    ...(moved.changes.length ? [`${label}: ${moved.changes.length} hook(s) will start the scripts in ${ctx.checkout}`] : []),
  ];
  return {
    steps: same(next, data) ? [] : [writeStep(ctx, file, json(next), lines.length ? lines : [`${label}: remove a hook registered twice`])],
    notes: [
      ...missingRules(data.permissions, 'allow', ctx.product).map((r) => `${label}: allow rule to add yourself, if you still want it: ${r}`),
      ...moved.stale.map((s) => `${label}: a ${s.event} hook starts a script this checkout does not have: ${s.hook.args[0]}`),
    ],
  };
}

function serversPlan(ctx) {
  const file = path.join(ctx.root, '.mcp.json');
  const { data, blocked = [] } = projectObject(ctx, file);
  const servers = isObj(data?.mcpServers) ? data.mcpServers : {};
  if (!Object.entries(servers).some(([n, s]) => ownServer(n, s))) return { blocked };
  if (!ctx.checkout) return {};
  const shipped = JSON.parse(fs.readFileSync(path.join(CORE_ROOT, '.mcp.json'), 'utf8').replaceAll('${CLAUDE_PLUGIN_ROOT}', JSON.stringify(CORE_ROOT).slice(1, -1)));
  const r = repointServers(servers, shipped.mcpServers);
  if (r.conflicts.length) return { blocked: [`.mcp.json: the name "${r.conflicts[0]}" belongs to a server that is not ours; rename it first`] };
  if (same(r.servers, servers)) return {};
  return { steps: [writeStep(ctx, file, json({ ...data, mcpServers: r.servers }), [`.mcp.json: our server is "${ctx.product}" and starts from ${ctx.checkout}`])] };
}

function memoryPlan(ctx, name) {
  const dir = path.join(ctx.root, '.claude', name);
  const label = `.claude/${name}`;
  if (!fs.existsSync(dir)) return {};
  const safe = confined(ctx.root, dir);
  if (!safe.ok) return { blocked: [`${label} was not read: ${safe.reason}`] };
  const pairs = fs.readdirSync(dir).map((from) => [from, memoryFolderNamed(ctx.product, from)]).filter(([from, to]) => to && to !== from);
  const both = pairs.filter(([, to]) => fs.existsSync(path.join(dir, to)));
  const steps = pairs.filter((p) => !both.includes(p)).map(([from, to]) => ({
    lines: [`${label}: rename ${from} to ${to}`],
    apply() {
      for (const x of [from, to]) {
        const check = confined(ctx.root, path.join(dir, x));
        if (!check.ok) throw new Error(check.reason);
      }
      if (fs.existsSync(path.join(dir, to))) throw new Error(`${to} exists`);
      fs.renameSync(path.join(dir, from), path.join(dir, to));
    },
  }));
  return { steps, blocked: both.map(([from, to]) => `${label}: both exist, ${from} and ${to}; join them yourself`) };
}

function instructionsPlan(ctx) {
  const file = path.join(ctx.root, 'CLAUDE.md');
  if (!fs.existsSync(file)) return {};
  if (!confined(ctx.root, file).ok) return {};
  const dir = stateName(ctx.root);
  const wired = rewireInstructions(fs.readFileSync(file, 'utf8'), ctx.product, dir);
  if (wired.state === 'replaced') return { steps: [writeStep(ctx, file, wired.text, ['CLAUDE.md: our section under the present name'])] };
  const former = PRODUCT_NAMES.filter((n) => n !== ctx.product).some((n) => wired.text.includes(instructionsBlock(n, dir).split('\n')[0]));
  return { notes: wired.state === 'edited' && former ? ['CLAUDE.md: our section was edited, so change the names in it yourself'] : [] };
}

function recordPlan(ctx) {
  const { state, file } = readState(ctx.root);
  if (!state || !ctx.checkout) return {};
  const next = repointRecord(state, { product: ctx.product, locate: ctx.locate });
  if (same(next, state)) return {};
  return {
    steps: [writeStep(ctx, file, json(next), [`${recordRel(ctx.root)}: follow the changes above`])],
    notes: ['run scripts/install.mjs again to refresh the copied agents and skills'],
  };
}

/** Settings that are not the project's: what to add there, never written. */
function foreignSettings(ctx) {
  const files = [ctx.userSettings, ...settingsFiles({ cwd: ctx.root, managedDirs: ctx.managedDirs }).filter((f) => ctx.managedDirs.some((d) => f.startsWith(d)))];
  const notes = files.flatMap((file) => {
    const { data } = readObject(file);
    return ['deny', 'ask', 'allow'].flatMap((k) => missingRules(data?.permissions, k, ctx.product).map((r) => `${file}: ${k} rule to add yourself: ${r}`));
  });
  return { notes };
}

const words = (v) => (typeof v === 'string' ? [v] : isObj(v) || Array.isArray(v) ? Object.entries(v).flatMap(([k, x]) => [k, ...words(x)]) : []);

/** Names in files that decide what is gated: reported, never written. */
function gateFiles(ctx) {
  const notes = STATE_FILES.flatMap((name) => stateFiles(ctx.root, name)).flatMap((file) => {
    const { data } = readObject(file);
    const found = [...new Set(words(data).filter((w) => !/\s/.test(w) && idNamed(ctx.product, w) !== w))];
    return found.map((w) => `${toPosix(path.relative(ctx.root, file))}: "${w}" is a former name; change it yourself if you still need the entry`);
  });
  return { notes };
}

/** Files a copy of a state folder would hold: what is local to one machine or session stays behind. */
function filesToCopy(base) {
  const entries = fs.readdirSync(base, { withFileTypes: true, recursive: true });
  const top = (e) => path.relative(base, path.join(e.parentPath, e.name)).split(path.sep)[0];
  return entries.filter((e) => e.isFile() && !LOCAL_STATE.includes(top(e))).length;
}

/**
 * The state folder: shown, never written by this release, --apply included. A copy, and not a move,
 * because a colleague or a CI job on an earlier release looks for the former folder only, and
 * would lose every gate without a word if it were gone.
 */
function folderPlan(ctx) {
  const present = STATE_DIRS[PRODUCT_NAMES.indexOf(ctx.product)];
  const names = stateBases(ctx.root).map((base) => path.basename(base));
  if (names.length > 1) {
    return { notes: [`there are ${names.length} state folders (${names.join(', ')}): the stricter value of each setting applies, and an override or approval counts only when all of them have it`] };
  }
  if (!names.length || names[0] === present) return {};
  const base = path.join(ctx.root, names[0]);
  if (!confined(ctx.root, base).ok) return { notes: [`${names[0]} is a link: it keeps working, and would not be copied`] };
  return { notes: [`${names[0]} keeps working under its name, and this release leaves it alone. A later release can copy it to ${present} (${filesToCopy(base)} file(s) today) and keep the original`] };
}

/** What there is to do in `root`: { steps: [{ lines, apply }], blocked: [line], notes: [line] }. */
export function migrationPlan({ root, userSettings = userSettingsFile(), managedDirs = managedSettingsDirs() }) {
  const product = currentProduct(CORE_ROOT);
  const pluginsDir = path.dirname(CORE_ROOT);
  const repo = path.dirname(pluginsDir);
  const checkout = path.basename(pluginsDir) === 'plugins' && fs.existsSync(path.join(repo, 'scripts', 'install.mjs')) ? repo : null;
  const ctx = { root, product, checkout, locate: hookLocator(pluginsDir, product), userSettings, managedDirs };
  const parts = [
    settingsPlan(ctx, 'settings.json'), settingsPlan(ctx, 'settings.local.json'), serversPlan(ctx),
    ...MEMORY_DIRS.map((d) => memoryPlan(ctx, d)), instructionsPlan(ctx), recordPlan(ctx), foreignSettings(ctx), gateFiles(ctx),
    folderPlan(ctx),
  ];
  const all = (key) => parts.flatMap((p) => p[key] || []);
  return { steps: all('steps'), blocked: all('blocked'), notes: all('notes') };
}

/* ------------------------------------------------------------------ command */

export function migrateCommand(args, { root }) {
  const apply = args.includes('--apply');
  if (args.some((a) => a !== '--apply' && a !== '--dry-run') || (apply && args.includes('--dry-run'))) {
    console.error('migrate takes --dry-run (default) or --apply, and nothing else.');
    return 2;
  }
  const plan = migrationPlan({ root });
  console.log(apply ? `Migrating ${root}` : `Preview for ${root}: nothing is changed; pass --apply to act`);
  const failed = [];
  for (const step of plan.steps) {
    try {
      if (apply) step.apply();
      for (const line of step.lines) console.log(`  ${apply ? 'done' : 'would'}  ${line}`);
    } catch (e) {
      failed.push(...step.lines.map((l) => `${l} (${e.message})`));
    }
  }
  for (const line of [...plan.blocked, ...failed]) console.log(`  not done  ${line}`);
  if (plan.notes.length) {
    console.log('For you to change, never written here:');
    for (const line of plan.notes) console.log(`  - ${line}`);
  }
  const open = plan.blocked.length + failed.length;
  if (!plan.steps.length && !open) console.log('Nothing to migrate.');
  return open || (!apply && plan.steps.length) ? 1 : 0;
}
