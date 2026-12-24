/**
 * `migrate`: bring what a project keeps under a former name of the product, or under the path of a
 * checkout that moved, to the present one. A preview unless --apply is given.
 *
 * Written with --apply, only in the project and in the person's own settings file, never through a
 * link. Each file is replaced in one step by a new one that was read back first, and its former
 * content stays beside it (`<file>.before-migrate`), so a run that is cut short loses nothing:
 *   - the memory folder of an agent we ship is copied; the original stays, because a colleague on an
 *     earlier release still reads it;
 *   - a deny, ask or allow rule on something of ours gains a second rule under the present name, in
 *     the same file, and the old one stays. Allow rules come last, only when no deny or ask rule
 *     that could cover the same call was left behind, and only when a person runs the command: not
 *     from a Claude Code session, so the product never widens permissions on its own
 *     (lib/allow-rules.mjs);
 *   - hook and MCP entries of a local install point at this checkout, and the install record
 *     follows; only when run from a source checkout, because a plugin cache path changes with
 *     every version;
 *   - the section the installer wrote in CLAUDE.md, when nobody edited it.
 *
 * Only printed: the deny and ask rules that cannot be translated, which come first; the state folder under a former name (it keeps working there), managed settings
 * (an administrator's), and names in the project's gate configuration, overrides and approvals
 * (they decide what is gated, so a person changes them).
 *
 * Exit codes: 0 nothing left to do, 1 something to do or left undone, 2 wrong usage.
 */
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PRODUCT_NAMES, STATE_DIRS, idNamed, memoryFolderNamed } from './names.mjs';
import { heldBackBy, heldBackReason, looseRules, missingTwins, rulesToCheck, untranslated, withTwins } from './allow-rules.mjs';
import { confined, readState, recordRel, toPosix } from './install-record.mjs';
import { isOwnMemory } from './own-agents.mjs';
import { isPlain, safeWrite } from './safe-write.mjs';
import { stateBases, stateFiles, stateName } from './state-folders.mjs';
import {
  currentProduct, hookLocator, instructionsBlock, ownServer, projectServerIsOurs, repointHooks, repointRecord, repointServers, rewireInstructions,
} from './own-entries.mjs';
import { managedSettingsDirs, settingsFiles, userSettingsFile } from './renamed-rules.mjs';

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

/** Keep the former content beside the file, once per run, readable by whoever could read the file. */
function backUp(ctx, base, file, raw) {
  if (ctx.kept.has(file)) return;
  const name = (n) => `${file}.before-migrate${n ? `-${n + 1}` : ''}`;
  let n = 0;
  while (fs.lstatSync(name(n), { throwIfNoEntry: false })) n += 1;
  safeWrite(base, name(n), raw, { mode: fs.statSync(file).mode & 0o777, verify: () => {} });
  ctx.kept.set(file, name(n));
}

/** Replace `file`, whose content was `raw` when the text was made, by `text`: whole, or not at all. */
function writeStep(ctx, { file, raw, text, lines, base = ctx.root }) {
  return {
    lines,
    apply() {
      const safe = confined(base, file);
      if (!safe.ok) throw new Error(safe.reason);
      if (!isPlain(file) || !fs.readFileSync(file).equals(raw)) throw new Error('the file was changed in the meantime; run the command again');
      backUp(ctx, base, file, raw);
      safeWrite(base, file, text, {
        verify(written) {
          if (written !== text) throw new Error('the new text could not be written in full');
          if (file.endsWith('.json')) JSON.parse(written);
        },
      });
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
  const { data, raw, blocked = [] } = ownObject(file, base, label);
  if (!data) return { blocked };
  const permissions = withTwins(data.permissions, ['deny', 'ask'], ctx.product, ctx);
  const moved = project && ctx.checkout && isObj(data.hooks) ? repointHooks(data.hooks, ctx.locate) : { hooks: data.hooks, changes: [], dropped: [], stale: [] };
  const next = { ...data, ...(permissions === undefined ? {} : { permissions }), ...(data.hooks === undefined ? {} : { hooks: moved.hooks }) };
  const lines = [
    ...['deny', 'ask'].flatMap((k) => missingTwins(data.permissions, k, ctx.product, ctx).map((r) => `${label}: add ${k} rule ${r.twin}`)),
    ...(moved.changes.length ? [`${label}: ${moved.changes.length} hook(s) will start the scripts in ${ctx.checkout}`] : []),
    ...moved.dropped.map((d) => `${label}: remove a second ${d.event} entry for ${path.basename(d.hook.args[0])}${d.hook.if ? `, limited to ${d.hook.if}: the other one covers every call` : ', equal to the other one'}`),
  ];
  return {
    steps: same(next, data) ? [] : [writeStep(ctx, { file, raw, text: json(next), lines, base })],
    check: ['deny', 'ask'].flatMap((k) => rulesToCheck(data.permissions, k, ctx.product, ctx).map((r) => `${label}: ${k} rule ${r}`)),
    notes: [
      ...untranslated(data.permissions, ctx.product, { server: ctx.server && project }).map((r) => `${label}: allow rule left as it is, because it is a path, a pattern of your own or a rule on something that is not ours: ${r}`),
      ...moved.stale.map((s) => `${label}: a ${s.event} hook starts a script this checkout does not have: ${s.hook.args[0]}`),
    ],
  };
}

/** Every settings file whose rules apply here, with what the plan does to it. */
function ruleSources(ctx) {
  const own = new Set(ownSettings(ctx).filter((t) => confined(t.base, t.file).ok).map((t) => t.file));
  const files = settingsFiles({ cwd: ctx.root, configDir: path.dirname(ctx.userSettings), managedDirs: ctx.managedDirs });
  return files.map((file) => {
    const { data, error } = readObject(file);
    return { file, permissions: data?.permissions, error, written: own.has(file) };
  });
}

/**
 * One step per settings file that holds allow rules of ours. Each reads its file again when it runs,
 * because the deny and ask steps have written it, and judges the rules as they are then.
 */
function allowPlan(ctx) {
  const loose = looseRules(ruleSources(ctx), ctx.product, ctx);
  const plans = ownSettings(ctx).map(({ file, base, label, project }) => {
    const { data } = ownObject(file, base, label);
    // In another project a server of that name may be somebody else's, so not in the person's file.
    const server = ctx.server && project;
    const missing = missingTwins(data?.permissions, 'allow', ctx.product, { server });
    const free = missing.filter(({ rule }) => !heldBackBy(rule, loose));
    const step = {
      allow: true,
      lines: free.map(({ twin }) => `${label}: add allow rule ${twin}`),
      apply() {
        const now = ownObject(file, base, label);
        if (!now.data) throw new Error(now.blocked?.[0] ?? 'the file is gone');
        const still = looseRules(ruleSources(ctx).map((s) => ({ ...s, written: false })), ctx.product, ctx);
        const next = withTwins(now.data.permissions, ['allow'], ctx.product, { server, keep: (r) => free.some((f) => f.twin === r) });
        const held = free.map((f) => heldBackBy(f.rule, still)).find(Boolean);
        if (held) throw new Error(heldBackReason(held));
        writeStep(ctx, { file, raw: now.raw, text: json({ ...now.data, permissions: next }), lines: [], base }).apply();
      },
    };
    const notes = missing.filter((m) => !free.includes(m))
      .map(({ rule, twin }) => `${label}: allow rule not carried over: ${twin}. ${heldBackReason(heldBackBy(rule, loose)).replace(/^t/, 'T')}. Add it yourself if that is what you want`);
    if (free.length && !project) notes.push(`${label}: these allow rules hold in every project of yours, so run this command in the others too; a rule that comes from a management server or from the command line cannot be read here`);
    return { steps: free.length ? [step] : [], notes };
  });
  return { steps: plans.flatMap((p) => p.steps), notes: plans.flatMap((p) => p.notes) };
}

function serversPlan(ctx) {
  const file = path.join(ctx.root, '.mcp.json');
  const { data, raw, blocked = [] } = projectObject(ctx, file);
  const servers = isObj(data?.mcpServers) ? data.mcpServers : {};
  const foreign = PRODUCT_NAMES.filter((n) => Object.hasOwn(servers, n) && !ownServer(n, servers[n]))
    .map((n) => `.mcp.json: the server "${n}" is not ours: it and the rules on mcp__${n} stay as they are`);
  if (!Object.entries(servers).some(([n, s]) => ownServer(n, s))) return { blocked, notes: foreign };
  if (!ctx.checkout) return { notes: foreign };
  const shipped = JSON.parse(fs.readFileSync(path.join(CORE_ROOT, '.mcp.json'), 'utf8').replaceAll('${CLAUDE_PLUGIN_ROOT}', JSON.stringify(CORE_ROOT).slice(1, -1)));
  const r = repointServers(servers, shipped.mcpServers);
  if (r.conflicts.length) return { blocked: [`.mcp.json: the name "${r.conflicts[0]}" belongs to a server that is not ours; rename it first`] };
  if (same(r.servers, servers)) return {};
  return { steps: [writeStep(ctx, { file, raw, text: json({ ...data, mcpServers: r.servers }), lines: [`.mcp.json: our server is "${ctx.product}" and starts from ${ctx.checkout}`] })] };
}

/** Every entry below `dir`: { files: [relative path], odd: the first that is no plain file or folder }. */
function listing(dir) {
  const files = [];
  let odd = null;
  // Not readdir's own recursion: it follows links, and a link may lead back here.
  const walk = (rel) => {
    for (const e of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
      const at = path.join(rel, e.name);
      if (e.isDirectory()) walk(at);
      else if (e.isFile()) files.push(at);
      else odd ??= at;
    }
  };
  walk('');
  return { files, odd };
}

/** Copy a folder in one step: under a temporary name first, so a copy cut short is never taken for the folder. */
function copyFolder(ctx, dir, from, to) {
  const tmp = path.join(dir, `.${to}.${crypto.randomUUID()}.tmp`);
  for (const x of [from, to]) {
    const check = confined(ctx.root, path.join(dir, x));
    if (!check.ok) throw new Error(check.reason);
  }
  try {
    fs.cpSync(path.join(dir, from), tmp, {
      recursive: true,
      filter(src) {
        const st = fs.lstatSync(src);
        if (!st.isFile() && !st.isDirectory()) throw new Error(`${path.relative(ctx.root, src)} is a link or not a plain file`);
        return true;
      },
    });
    if (fs.existsSync(path.join(dir, to))) throw new Error(`${to} exists`);
    fs.renameSync(tmp, path.join(dir, to));
  } catch (err) {
    fs.rmSync(tmp, { recursive: true, force: true });
    throw err;
  }
}

/** The memory of the agents we ship, and of no other: copied to the present name, the original kept. */
function memoryPlan(ctx, name) {
  const dir = path.join(ctx.root, '.claude', name);
  const label = `.claude/${name}`;
  if (!fs.existsSync(dir)) return {};
  const safe = confined(ctx.root, dir);
  if (!safe.ok) return { blocked: [`${label} was not read: ${safe.reason}`] };
  const pairs = fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory() && isOwnMemory(e.name))
    .map((e) => [e.name, memoryFolderNamed(ctx.product, e.name)]).filter(([from, to]) => to && to !== from);
  const plans = pairs.map(([from, to]) => {
    const { files, odd } = listing(path.join(dir, from));
    if (fs.existsSync(path.join(dir, to))) {
      const missing = files.filter((f) => !fs.existsSync(path.join(dir, to, f)));
      return missing.length ? { notes: [`${label}: both exist, ${from} and ${to}, and ${missing.length} file(s) are only in the first: ${missing.slice(0, 3).join(', ')}. The agent reads the second; copy what you still need`] } : {};
    }
    if (odd) return { blocked: [`${label}/${from}: not copied, because ${odd} is a link or not a plain file`] };
    return { steps: [{ lines: [`${label}: copy ${from} to ${to}; the original stays`], apply: () => copyFolder(ctx, dir, from, to) }] };
  });
  return { steps: plans.flatMap((p) => p.steps || []), blocked: plans.flatMap((p) => p.blocked || []), notes: plans.flatMap((p) => p.notes || []) };
}

function instructionsPlan(ctx) {
  const file = path.join(ctx.root, 'CLAUDE.md');
  if (!isPlain(file) || !confined(ctx.root, file).ok) return {};
  const dir = stateName(ctx.root);
  const raw = fs.readFileSync(file);
  const wired = rewireInstructions(raw.toString('utf8'), ctx.product, dir);
  if (wired.state === 'replaced') return { steps: [writeStep(ctx, { file, raw, text: wired.text, lines: ['CLAUDE.md: our section under the present name'] })] };
  const former = PRODUCT_NAMES.filter((n) => n !== ctx.product).some((n) => wired.text.includes(instructionsBlock(n, dir).split('\n')[0]));
  return { notes: wired.state === 'edited' && former ? ['CLAUDE.md: our section was edited, so change the names in it yourself'] : [] };
}

function recordPlan(ctx) {
  const { state, file } = readState(ctx.root);
  if (!state || !ctx.checkout) return {};
  const next = repointRecord(state, { product: ctx.product, locate: ctx.locate });
  if (same(next, state)) return {};
  return {
    steps: [writeStep(ctx, { file, raw: fs.readFileSync(file), text: json(next), lines: [`${recordRel(ctx.root)}: follow the changes above`] })],
    notes: ['run scripts/install.mjs again to refresh the copied agents and skills'],
  };
}

/** Settings we do not write, an administrator's or those of a folder above: what is missing there. */
function foreignSettings(ctx) {
  const files = ruleSources(ctx).filter((s) => !s.written).map((s) => s.file);
  const notes = files.flatMap((file) => {
    const { data } = readObject(file);
    return [
      ...['deny', 'ask', 'allow'].flatMap((k) => missingTwins(data?.permissions, k, ctx.product, ctx).map((r) => `${file}: ${k} rule to add yourself: ${r.twin}`)),
      ...['deny', 'ask'].flatMap((k) => rulesToCheck(data?.permissions, k, ctx.product, ctx).map((r) => `${file}: ${k} rule to check yourself, because it cannot be translated: ${r}`)),
    ];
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
  return listing(base).files.filter((f) => !LOCAL_STATE.includes(f.split(path.sep)[0])).length;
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

/** What there is to do in `root`: { steps: [{ lines, apply }], check: [line], blocked: [line], notes: [line], kept: Map }. */
export function migrationPlan({ root, userSettings = userSettingsFile(), managedDirs = managedSettingsDirs() }) {
  const product = currentProduct(CORE_ROOT);
  const pluginsDir = path.dirname(CORE_ROOT);
  const repo = path.dirname(pluginsDir);
  const checkout = path.basename(pluginsDir) === 'plugins' && fs.existsSync(path.join(repo, 'scripts', 'install.mjs')) ? repo : null;
  const ctx = {
    root, product, checkout, locate: hookLocator(pluginsDir, product), userSettings, managedDirs, server: projectServerIsOurs(root), kept: new Map(),
  };
  const parts = [
    ...ownSettings(ctx).map((target) => settingsPlan(ctx, target)), serversPlan(ctx),
    ...MEMORY_DIRS.map((d) => memoryPlan(ctx, d)), instructionsPlan(ctx), recordPlan(ctx), foreignSettings(ctx), gateFiles(ctx),
    folderPlan(ctx), allowPlan(ctx),
  ];
  const all = (key) => parts.flatMap((p) => p[key] || []);
  return { steps: all('steps'), check: all('check'), blocked: all('blocked'), notes: all('notes'), kept: ctx.kept };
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
  if (plan.check.length) {
    console.log('First, rules of yours that cannot be translated. They keep their force under the former name; add the same rule under the present one:');
    for (const line of plan.check) console.log(`  - ${line}`);
  }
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
  if (plan.kept.size) {
    console.log('The former content is kept beside each file, and may hold the same secrets: delete it when you no longer need it.');
    for (const copy of plan.kept.values()) console.log(`  ${copy}`);
  }
  const open = plan.check.length + plan.blocked.length + failed.length;
  if (!plan.steps.length && !open) console.log('Nothing to migrate.');
  return open || (!apply && plan.steps.length) ? 1 : 0;
}
