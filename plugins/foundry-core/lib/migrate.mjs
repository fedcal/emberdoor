/**
 * `migrate`: bring what a project keeps under a former name of the product, or under the path of a
 * checkout that moved, to the present one. A preview unless --apply is given.
 *
 * Written with --apply, only in the project and in the person's own settings file, never through a
 * link:
 *   - agent memory folders are renamed; when both names exist, neither is touched;
 *   - a deny, ask or allow rule on something of ours gains a second rule under the present name, in
 *     the same file, and the old one stays. Allow rules come last, only when no deny or ask rule of
 *     their kind was left behind, and only when a person runs the command: not from a Claude Code
 *     session, so the product never widens permissions on its own (lib/allow-rules.mjs);
 *   - hook and MCP entries of a local install point at this checkout, and the install record
 *     follows; only when run from a source checkout, because a plugin cache path changes with
 *     every version;
 *   - the section the installer wrote in CLAUDE.md, when nobody edited it.
 *
 * Only printed: the state folder under a former name (it keeps working there), managed settings
 * (an administrator's), and names in the project's gate configuration, overrides and approvals
 * (they decide what is gated, so a person changes them).
 *
 * Exit codes: 0 nothing left to do, 1 something to do or left undone, 2 wrong usage.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PRODUCT_NAMES, STATE_DIRS, idNamed, memoryFolderNamed } from './names.mjs';
import { heldBackBy, looseRules, missingRules, untranslated, withTwins } from './allow-rules.mjs';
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

/* --------------------------------------------------------------------- plan */

function writeStep(ctx, file, text, lines, base = ctx.root) {
  return {
    lines,
    apply() {
      const safe = confined(base, file);
      if (!safe.ok) throw new Error(safe.reason);
      fs.writeFileSync(file, text);
    },
  };
}

const json = (data) => `${JSON.stringify(data, null, 2)}\n`;

/** A file the plan may write: { data }, or an empty result after noting why it cannot. */
function ownObject(file, base, label) {
  if (!fs.lstatSync(file, { throwIfNoEntry: false })) return {};
  const safe = confined(base, file);
  const read = safe.ok ? readObject(file) : { error: `cannot be used (${safe.reason})` };
  return read.error ? { blocked: [`${label} ${read.error}`] } : read;
}
const projectObject = (ctx, file) => ownObject(file, ctx.root, toPosix(path.relative(ctx.root, file)));

/** The settings files a person's rules may be written to: the project's two and their own. */
function ownSettings(ctx) {
  const project = ['settings.json', 'settings.local.json']
    .map((n) => ({ file: path.join(ctx.root, '.claude', n), base: ctx.root, label: `.claude/${n}`, project: true }));
  const user = { file: ctx.userSettings, base: path.dirname(ctx.userSettings), label: ctx.userSettings, project: false };
  return [...project, ...(project.some((p) => p.file === user.file) ? [] : [user])];
}

function settingsPlan(ctx, { file, base, label, project }) {
  const { data, blocked = [] } = ownObject(file, base, label);
  if (!data) return { blocked };
  const permissions = withTwins(data.permissions, ['deny', 'ask'], ctx.product);
  const moved = project && ctx.checkout && isObj(data.hooks) ? repointHooks(data.hooks, ctx.locate) : { hooks: data.hooks, changes: [], stale: [] };
  const next = { ...data, ...(permissions === undefined ? {} : { permissions }), ...(data.hooks === undefined ? {} : { hooks: moved.hooks }) };
  const lines = [
    ...['deny', 'ask'].flatMap((k) => missingRules(data.permissions, k, ctx.product).map((r) => `${label}: add ${k} rule ${r}`)),
    ...(moved.changes.length ? [`${label}: ${moved.changes.length} hook(s) will start the scripts in ${ctx.checkout}`] : []),
  ];
  return {
    steps: same(next, data) ? [] : [writeStep(ctx, file, json(next), lines.length ? lines : [`${label}: remove a hook registered twice`], base)],
    notes: [
      ...untranslated(data.permissions, ctx.product).map((r) => `${label}: allow rule left as it is, because it is a path or a pattern of your own: ${r}`),
      ...moved.stale.map((s) => `${label}: a ${s.event} hook starts a script this checkout does not have: ${s.hook.args[0]}`),
    ],
  };
}

/** Every settings file whose rules apply here, with what the plan does to it. */
function ruleSources(ctx) {
  const own = new Set(ownSettings(ctx).filter((t) => confined(t.base, t.file).ok).map((t) => t.file));
  const files = settingsFiles({ cwd: ctx.root, configDir: path.dirname(ctx.userSettings), managedDirs: ctx.managedDirs });
  return files.map((file) => ({ file, permissions: readObject(file).data?.permissions, written: own.has(file) }));
}

/**
 * One step per settings file that holds allow rules of ours. Each reads its file again when it runs,
 * because the deny and ask steps have written it, and judges the rules as they are then.
 */
function allowPlan(ctx) {
  const loose = looseRules(ruleSources(ctx), ctx.product);
  const plans = ownSettings(ctx).map(({ file, base, label }) => {
    const { data } = ownObject(file, base, label);
    const missing = missingRules(data?.permissions, 'allow', ctx.product);
    const free = missing.filter((r) => !heldBackBy(r, loose));
    const step = {
      allow: true,
      lines: free.map((r) => `${label}: add allow rule ${r}`),
      apply() {
        const now = ownObject(file, base, label);
        if (!now.data) throw new Error(now.blocked?.[0] ?? 'the file is gone');
        const still = looseRules(ruleSources(ctx).map((s) => ({ ...s, written: false })), ctx.product);
        const next = withTwins(now.data.permissions, ['allow'], ctx.product, (r) => free.includes(r));
        const held = free.map((r) => heldBackBy(r, still)).find(Boolean);
        if (held) throw new Error(`${held.kind} rule ${held.rule} has no equivalent yet`);
        writeStep(ctx, file, json({ ...now.data, permissions: next }), [], base).apply();
      },
    };
    const notes = missing.filter((r) => !free.includes(r)).map((r) => {
      const held = heldBackBy(r, loose);
      return `${label}: allow rule not carried over: ${r}. The ${held.kind} rule ${held.rule} in ${held.file} has no equivalent under the present name, and the copy could go past it`;
    });
    return { steps: free.length ? [step] : [], notes };
  });
  return { steps: plans.flatMap((p) => p.steps), notes: plans.flatMap((p) => p.notes) };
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

/** Settings we do not write, an administrator's or those of a folder above: what is missing there. */
function foreignSettings(ctx) {
  const files = ruleSources(ctx).filter((s) => !s.written).map((s) => s.file);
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
    ...ownSettings(ctx).map((target) => settingsPlan(ctx, target)), serversPlan(ctx),
    ...MEMORY_DIRS.map((d) => memoryPlan(ctx, d)), instructionsPlan(ctx), recordPlan(ctx), foreignSettings(ctx), gateFiles(ctx),
    folderPlan(ctx), allowPlan(ctx),
  ];
  const all = (key) => parts.flatMap((p) => p[key] || []);
  return { steps: all('steps'), blocked: all('blocked'), notes: all('notes') };
}

/* ------------------------------------------------------------------ command */

/**
 * Throws inside a Claude Code session, where an allow rule must not be written. Not a boundary, since
 * a command can clear the variable (lib/profile-guard.mjs says why): it keeps an agent from adding
 * permissions in the ordinary course.
 */
function refuseInSession() {
  if (process.env.CLAUDECODE) throw new Error('permissions are added by a person: run this in your own terminal, outside Claude Code');
}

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
      if (apply && step.allow) refuseInSession();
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
