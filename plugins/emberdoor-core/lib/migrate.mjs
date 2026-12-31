/**
 * `migrate`: bring what a project keeps under a former name of the product, or under the path of a
 * checkout that moved, to the present one. A preview unless --apply is given.
 *
 * Written with --apply, only in the project and in the person's own settings file, never through a
 * link. Each file is replaced in one step by a new one that was read back first, and its former
 * content is kept where git does not show it (lib/migrate-keep.mjs):
 *   - a deny or ask rule on something of ours gains a second rule under the present name, in the same
 *     file, and the old one stays; so does a list there that refuses our server by name;
 *   - hook and MCP entries of a local install point at this checkout, and the install record
 *     follows; only when run from a source checkout, because a plugin cache path changes with
 *     every version;
 *   - the section the installer wrote in CLAUDE.md, when nobody edited it.
 *
 * Only printed: what a person has to translate, first (lib/migrate-by-hand.mjs); allow rules under the
 * present name, ready to paste, because the product never widens permissions on its own; the memory
 * folders of our agents, never copied, because a rule, a hook or a sandbox may protect them; the state
 * folder under a former name (it keeps working there); managed settings (an administrator's); and
 * names in the project's gate configuration, overrides and approvals
 * (they decide what is gated, so a person changes them).
 *
 * Exit codes: 0 nothing left to do, 1 something to do or left undone, 2 wrong usage.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PRODUCT_NAMES, STATE_DIRS, idNamed, memoryFolderNamed } from './names.mjs';
import { confined, readState, recordRel, toPosix } from './install-record.mjs';
import { agentsByHand, claudeFoldersBelow, hooksByHand, rejectionsByHand, rulesByHand, settingsIn } from './migrate-by-hand.mjs';
import { keep, keepingPlace } from './migrate-keep.mjs';
import { isOwnMemory } from './own-agents.mjs';
import { missingRejections, missingTwins, openRejections, openRules, withRejections, withTwins } from './rule-twins.mjs';
import { isPlain, safeWrite } from './safe-write.mjs';
import { stateBases, stateFiles, stateName } from './state-folders.mjs';
import {
  currentProduct, hookLocator, instructionsBlock, ownServer, projectServerIsOurs, recordableServers, repointHooks, repointRecord, repointServers,
  rewireInstructions,
} from './own-entries.mjs';
import { managedSettingsDirs, relativeSetting, settingsFiles, userConfigDirs, userSettingsFile } from './renamed-rules.mjs';

const CORE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MEMORY_DIRS = ['agent-memory', 'agent-memory-local'];
const STATE_FILES = ['config.json', 'overrides.json', 'approvals.json'];
const LOCAL_STATE = ['scratch', 'metrics', 'blackboard', 'install-state.json', 'plugin-data'];

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** { data, raw } for a JSON object, { absent } or { error }. */
function readObject(file) {
  let raw;
  try {
    if (fs.existsSync(file) && !isPlain(file)) return { error: 'cannot be read (it is not a plain file)' };
    raw = fs.readFileSync(file);
  } catch (e) {
    return e.code === 'ENOENT' ? { absent: true } : { error: `cannot be read (${e.code || e.message})` };
  }
  try {
    const data = JSON.parse(raw.toString('utf8').replace(/^\uFEFF/, ''));
    return isObj(data) ? { data, raw } : { error: 'is not valid: it must hold a JSON object' };
  } catch { return { error: 'is not valid JSON' }; }
}

/* --------------------------------------------------------------------- plan */

/** Replace `file`, whose content was `raw` when the text was made, by `text`: whole, or not at all. */
function writeStep(ctx, { file, raw, text, lines, base = ctx.root }) {
  const place = keepingPlace(ctx, file, base);
  if (!place) return { blocked: lines.map((l) => `${l} (git would show the copy of the former content, which may hold secrets: change the file yourself)`) };
  return {
    kept: [place.copy],
    steps: [{
      lines,
      apply() {
        const safe = confined(base, file);
        if (!safe.ok) throw new Error(safe.reason);
        if (!isPlain(file) || !fs.readFileSync(file).equals(raw)) throw new Error('the file was changed in the meantime; run the command again');
        keep(place, raw, fs.statSync(file).mode & 0o777);
        safeWrite(base, file, text, {
          verify(written) {
            if (written !== text) throw new Error('the new text could not be written in full');
            if (file.endsWith('.json')) JSON.parse(written);
          },
        });
      },
    }],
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
  if (!ctx.userSettings) return project; // unsureSettings() says why
  const user = { file: ctx.userSettings, base: path.dirname(ctx.userSettings), label: ctx.userSettings, project: false };
  return [...project, ...(project.some((p) => p.file === user.file) ? [] : [user])];
}

function settingsPlan(ctx, { file, base, label, project }) {
  const { data, raw, blocked = [] } = ownObject(file, base, label);
  if (!data) return { blocked };
  const permissions = withTwins(data.permissions, ['deny', 'ask'], ctx.product, ctx);
  const moved = project && ctx.checkout && isObj(data.hooks) ? repointHooks(data.hooks, ctx.locate) : { hooks: data.hooks, changes: [], dropped: [], stale: [] };
  const refused = ctx.server ? withRejections(data, ctx.product) : data;
  const next = { ...refused, ...(permissions === undefined ? {} : { permissions }), ...(data.hooks === undefined ? {} : { hooks: moved.hooks }) };
  const lines = [
    ...['deny', 'ask'].flatMap((k) => missingTwins(data.permissions, k, ctx.product, ctx).map((r) => `${label}: add ${k} rule ${r}`)),
    ...(refused === data ? [] : missingRejections(data, ctx.product).map((key) => `${label}: add "${ctx.product}" to ${key}`)),
    ...(moved.changes.length ? [`${label}: ${moved.changes.length} hook(s) will start the scripts in ${ctx.checkout}`] : []),
    ...moved.dropped.map((d) => `${label}: remove a second ${d.event} entry for ${path.basename(d.hook.args[0])}${d.hook.if ? `, limited to ${d.hook.if}: the other one covers every call` : ', equal to the other one'}`),
  ];
  // In another project a server of that name may be somebody else's: not in the person's own file.
  const allow = missingTwins(data.permissions, 'allow', ctx.product, { server: ctx.server && project });
  return {
    ...(same(next, data) ? {} : writeStep(ctx, { file, raw, text: json(next), lines, base })),
    check: ['deny', 'ask'].flatMap((k) => openRules(data.permissions, k, ctx.product, ctx).map((r) => `${label}: ${k} rule ${r}`)),
    paste: allow.length ? [{ label, allow }] : [],
    notes: moved.stale.map((s) => `${label}: a ${s.event} hook starts a script this checkout does not have: ${s.hook.args[0]}`),
  };
}

/** Every settings file that is read, those of the folders below too: { file, data, raw, error, written, below }. */
function readSettings(ctx) {
  const own = new Set(ownSettings(ctx).filter((t) => confined(t.base, t.file).ok).map((t) => t.file));
  const files = settingsFiles({ cwd: ctx.root, configDirs: ctx.configDirs, managedDirs: ctx.managedDirs });
  const below = ctx.below.folders.flatMap(settingsIn).filter((f) => !files.includes(f));
  return [...files.map((file) => ({ file, below: false })), ...below.map((file) => ({ file, below: true }))]
    .map((s) => ({ ...s, ...readObject(s.file), written: own.has(s.file) }));
}

/** What a person has to translate in places we never write, each with its file and line. */
function byHandPlan(ctx) {
  const agents = [path.join(ctx.root, '.claude'), ...ctx.configDirs, ...ctx.below.folders];
  return {
    check: [
      ...ctx.settings.filter((s) => s.below).flatMap((s) => (s.error ? [`${s.file} ${s.error}`] : rulesByHand(s, ctx))),
      ...ctx.settings.flatMap((s) => [...rejectionsByHand(s, ctx), ...hooksByHand(s, ctx)]),
      ...[...new Set(agents)].flatMap((folder) => agentsByHand(folder, ctx)),
      ...ctx.below.unread.map((f) => `${f} could not be searched for settings`),
    ],
  };
}

/**
 * Why our server may not take the present name, or null: a person's rejection names it by the former
 * one, in a file that will not say the present one too, or a file nobody can read may hold one.
 */
function serverHeldBy(ctx, settings, settled) {
  for (const s of settings) {
    if (s.error) return `${s.file} ${s.error} and may refuse it by name`;
    if (openRejections(s.data, ctx.product).some((r) => r.key === 'deniedMcpServers') || (missingRejections(s.data, ctx.product).length && !settled(s))) return `${s.file} refuses it under the former name`;
  }
  return ctx.below.unread.length ? `${ctx.below.unread[0]} could not be searched for a list that refuses it` : null;
}

/** The same question for the installer, which gives the present name to refusals in `settled` only. */
export function installHeldBy(root, settled) {
  const ctx = installContext(root);
  return serverHeldBy(ctx, readSettings(ctx), (s) => path.resolve(s.file) === path.resolve(settled));
}

/** The person's own settings file, or null when a relative CLAUDE_CONFIG_DIR leaves open which one it is. */
const ownUserSettings = () => (relativeSetting() ? null : userSettingsFile());
const configDirsOf = (root, userSettings) => (userSettings ? [path.dirname(userSettings)] : userConfigDirs([root]));

const installContext = (root) => ({
  root, product: currentProduct(CORE_ROOT), userSettings: ownUserSettings(), configDirs: configDirsOf(root, ownUserSettings()), managedDirs: managedSettingsDirs(), below: claudeFoldersBelow(root),
});

/**
 * For the installer, which copies the skill under its present name: each settings file that limits it
 * under a former one only, and the entry that limits it now: [{ file, former, entry }].
 */
export function skillSettingsLost(root) {
  const ctx = installContext(root);
  return readSettings(ctx).filter((s) => s.data).flatMap(({ file, data }) => openRejections(data, ctx.product)
    .filter((r) => r.key === 'skillOverrides' && r.value !== 'on')
    .map((r) => ({ file, former: r.name, entry: `"${idNamed(ctx.product, r.name)}": ${JSON.stringify(r.value)}` })));
}

/** `stuck`: the settings files that this plan cannot write. */
function serversPlan(ctx, stuck) {
  const file = path.join(ctx.root, '.mcp.json');
  const { data, raw, blocked = [] } = projectObject(ctx, file);
  const servers = isObj(data?.mcpServers) ? data.mcpServers : {};
  const foreign = PRODUCT_NAMES.filter((n) => Object.hasOwn(servers, n) && !ownServer(n, servers[n]))
    .map((n) => `.mcp.json: the server "${n}" is not ours: it and the rules on mcp__${n} stay as they are`);
  if (!Object.entries(servers).some(([n, s]) => ownServer(n, s))) return { blocked, notes: foreign };
  if (!ctx.checkout) return { notes: foreign };
  const shipped = JSON.parse(fs.readFileSync(path.join(CORE_ROOT, '.mcp.json'), 'utf8').replaceAll('${CLAUDE_PLUGIN_ROOT}', JSON.stringify(CORE_ROOT).slice(1, -1)));
  const r = repointServers(servers, shipped.mcpServers);
  if (r.conflicts.length) return { blocked: [`.mcp.json: the name "${r.conflicts[0]}" belongs to a server that is not ours; rename it first`], notes: foreign };
  if (same(r.servers, servers)) return { notes: foreign };
  const held = r.renamed.length ? serverHeldBy(ctx, ctx.settings, (s) => s.written && !stuck.includes(s.file)) : null;
  if (held) return { blocked: [`.mcp.json: our server keeps the name "${r.renamed[0][0]}", because ${held}`], notes: foreign };
  const plan = writeStep(ctx, { file, raw, text: json({ ...data, mcpServers: r.servers }), lines: [`.mcp.json: our server is "${ctx.product}" and starts from ${ctx.checkout}`] });
  const steps = (plan.steps || []).map((step) => ({
    ...step,
    apply() {
      // The settings were written a moment ago, or should have been: read them again.
      const now = r.renamed.length ? serverHeldBy(ctx, readSettings(ctx), () => false) : null;
      if (now) throw new Error(now);
      step.apply();
    },
  }));
  return { ...plan, steps, notes: foreign, after: steps.length ? r.servers : null };
}

/** How many plain files there are below `dir`, links not followed. */
function countFiles(dir, skip = []) {
  return fs.readdirSync(dir, { withFileTypes: true }).filter((e) => !skip.includes(e.name))
    .reduce((n, e) => n + (e.isDirectory() ? countFiles(path.join(dir, e.name)) : Number(e.isFile())), 0);
}

/** The memory folders of the agents we ship, and of no other, that the agent no longer reads. */
function memoryPlan(ctx) {
  const found = MEMORY_DIRS.flatMap((name) => {
    const dir = path.join(ctx.root, '.claude', name);
    if (!fs.existsSync(dir)) return [];
    if (!confined(ctx.root, dir).ok) return [`.claude/${name} was not read, because it is a link`];
    return fs.readdirSync(dir).filter(isOwnMemory).map((from) => [from, memoryFolderNamed(ctx.product, from)])
      .filter(([from, to]) => to !== from && !fs.existsSync(path.join(dir, to))).map(([from, to]) => `.claude/${name}/${from} is now .claude/${name}/${to}`);
  });
  const how = 'to keep what these agents remember, copy each folder to its new name and leave the original, which an earlier release still reads. First write for the new name every rule, hook or sandbox entry you have on the old one';
  return { notes: found.length ? [...found, how] : [] };
}

function instructionsPlan(ctx) {
  const file = path.join(ctx.root, 'CLAUDE.md');
  if (!isPlain(file) || !confined(ctx.root, file).ok) return {};
  const dir = stateName(ctx.root);
  const raw = fs.readFileSync(file);
  const wired = rewireInstructions(raw.toString('utf8'), ctx.product, dir);
  if (wired.state === 'replaced') return writeStep(ctx, { file, raw, text: wired.text, lines: ['CLAUDE.md: our section under the present name'] });
  const former = PRODUCT_NAMES.filter((n) => n !== ctx.product).some((n) => wired.text.includes(instructionsBlock(n, dir).split('\n')[0]));
  return { notes: wired.state === 'edited' && former ? ['CLAUDE.md: our section was edited, so change the names in it yourself'] : [] };
}

/** `after`: the servers once the plan has run; without them .mcp.json stays as it is, and so does what the record may list. */
function recordPlan(ctx, after) {
  const { state, file } = readState(ctx.root);
  if (!state || !ctx.checkout) return {};
  const moved = repointRecord(state, { product: ctx.product, locate: ctx.locate });
  const mcp = state.merged?.mcp;
  const onDisk = projectObject(ctx, path.join(ctx.root, '.mcp.json'));
  const servers = onDisk.blocked ? mcp?.servers : recordableServers([...(mcp?.servers || []), ...(moved.merged.mcp?.servers || [])], after ?? onDisk.data?.mcpServers);
  const next = mcp ? { ...moved, merged: { ...moved.merged, mcp: { ...mcp, servers } } } : moved;
  if (same(next, state)) return {};
  return {
    ...writeStep(ctx, { file, raw: fs.readFileSync(file), text: json(next), lines: [`${recordRel(ctx.root)}: follow the changes above`] }),
    notes: ['run scripts/install.mjs again to refresh the copied agents and skills'],
  };
}

/** Is it a file that may be the person's own, or may not? */
const isUnsure = (ctx, s) => !ctx.userSettings && !s.written && ctx.configDirs.some((d) => path.join(d, 'settings.json') === s.file);
/** What is missing in such a file: said as left undone, because nobody else will do it. */
function unsureSettings(ctx) {
  return {
    blocked: ctx.settings.filter((s) => s.data && isUnsure(ctx, s)).flatMap(({ file, data }) => [
      ...['deny', 'ask'].flatMap((k) => missingTwins(data.permissions, k, ctx.product, ctx).map((r) => `add ${k} rule ${r}`)),
      ...(ctx.server ? missingRejections(data, ctx.product).map((key) => `add "${ctx.product}" to ${key}`) : []),
    ].map((what) => `${file}: ${what} (CLAUDE_CONFIG_DIR is a relative path, so it is not certain that this file is yours: set it to a full path and run the command again, or change the file yourself)`)),
  };
}

/** Settings we do not write, an administrator's or those of a folder above: what is missing there. */
function foreignSettings(ctx) {
  const notes = ctx.settings.filter((s) => !s.written && !s.below && s.data).flatMap(({ file, data }) => [
    ...(isUnsure(ctx, { file }) ? ['allow'] : ['deny', 'ask', 'allow']).flatMap((k) => missingTwins(data.permissions, k, ctx.product, ctx).map((twin) => `${file}: ${k} rule to add yourself: ${twin}`)),
    ...['deny', 'ask'].flatMap((k) => openRules(data.permissions, k, ctx.product, ctx).map((r) => `${file}: ${k} rule to check yourself, because it cannot be translated: ${r}`)),
  ]);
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
  return { notes: [`${names[0]} keeps working under its name, and this release leaves it alone. A later release can copy it to ${present} (${countFiles(base, LOCAL_STATE)} file(s) today) and keep the original`] };
}

/**
 * What there is to do in `root`: { steps: [{ lines, apply }], check, blocked, notes, kept: [line],
 * paste: [{ label, allow }] }.
 */
export function migrationPlan({ root, userSettings = ownUserSettings(), managedDirs = managedSettingsDirs() }) {
  const product = currentProduct(CORE_ROOT);
  const pluginsDir = path.dirname(CORE_ROOT);
  const repo = path.dirname(pluginsDir);
  const checkout = path.basename(pluginsDir) === 'plugins' && fs.existsSync(path.join(repo, 'scripts', 'install.mjs')) ? repo : null;
  const base = {
    root, product, checkout, locate: hookLocator(pluginsDir, product), userSettings, configDirs: configDirsOf(root, userSettings), managedDirs, server: projectServerIsOurs(root), below: claudeFoldersBelow(root),
  };
  const ctx = { ...base, settings: readSettings(base) };
  const settings = ownSettings(ctx).map((target) => ({ file: target.file, plan: settingsPlan(ctx, target) }));
  const servers = serversPlan(ctx, settings.filter((s) => s.plan.blocked?.length).map((s) => s.file));
  const parts = [
    byHandPlan(ctx), ...settings.map((s) => s.plan), servers, instructionsPlan(ctx), recordPlan(ctx, servers.after),
    memoryPlan(ctx), unsureSettings(ctx), foreignSettings(ctx), gateFiles(ctx), folderPlan(ctx),
  ];
  const all = (key) => parts.flatMap((p) => p[key] || []);
  return { steps: all('steps'), check: all('check'), blocked: all('blocked'), notes: all('notes'), kept: all('kept'), paste: all('paste') };
}

/* ------------------------------------------------------------------ command */

function printPaste(paste) {
  if (!paste.length) return;
  console.log('Your allow rules under the present name. Nothing is allowed until you add it yourself, in a file of your choice:');
  for (const { label, allow } of paste) {
    console.log(`  from ${label}`);
    console.log(json({ permissions: { allow } }).trimEnd());
  }
}

export function migrateCommand(args, { root }) {
  const apply = args.includes('--apply');
  if (args.some((a) => a !== '--apply' && a !== '--dry-run') || (apply && args.includes('--dry-run'))) {
    console.error('migrate takes --dry-run (default) or --apply, and nothing else.');
    return 2;
  }
  const plan = migrationPlan({ root });
  console.log(apply ? `Migrating ${root}` : `Preview for ${root}: nothing is changed; pass --apply to act`);
  if (plan.check.length) {
    console.log('First, something to do by hand. These name something of ours under its former name only, and do not apply to the present one. Add the same under the present name:');
    for (const line of plan.check) console.log(`  - ${line}`);
  }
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
  printPaste(plan.paste);
  if (plan.kept.length) {
    console.log(`The former content of each changed file ${apply ? 'is' : 'will be'} kept here, and may hold the same secrets. Delete it when you no longer need it:`);
    for (const copy of plan.kept) console.log(`  ${copy}`);
  }
  const open = plan.check.length + plan.blocked.length + failed.length;
  if (!plan.steps.length && !open && !plan.paste.length) console.log('Nothing to migrate.');
  return open || (!apply && plan.steps.length) ? 1 : 0;
}
