/**
 * `emberdoor stacks`: which stacks this repository uses, and the pack of checks for each (ROADMAP M104).
 *
 *   emberdoor stacks [list]            the stacks found here, the files that show it, and the pack for each
 *   emberdoor stacks show <pack>       what a pack would run here, and what it leaves to a reader
 *   emberdoor stacks check [<pack>]    run it. Without a name: the packs in "stacks": { "packs": [...] }
 *
 *   --at <dir>            a directory of the repository, for a project that is not at its top
 *   --timeout <seconds>   the longest one check or tool may take
 *   --json                one JSON object; for check, the findings are finding.v1 records
 *   --plugins-dir <dir>   read the plugins of this directory, all of them enabled
 *
 * `check` RUNS THE PROJECT'S OWN TOOLS (its installed compiler and linter), and those read the project's
 * configuration, which can be code. It is as safe as running them yourself, no safer. It asks for no download.
 * What code of the project a pack runs is printed on the error stream before anything starts.
 * Naming a pack, or listing it in the configuration, is the confirmation; nothing else starts one.
 *
 * EXIT CODES
 *   0  everything was looked at and nothing was found. An item marked REVIEW needs a person to confirm it.
 *   1  at least one finding.
 *   2  something could not be measured: no pack chosen, a tool that is not installed or stopped, a file that
 *      cannot be read. 1 wins over 2; the findings are printed either way.
 */

import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

import { config, readConfig } from './emberdoor.mjs';
import { loadEnabledPacks } from './packs.mjs';
import { defaultPluginsDir, enabledPluginNames, pluginRoots } from './plugins.mjs';
import { clean } from './eol/files.mjs';
import { stateBase, stateBases } from './state-folders.mjs';
import { COMMAND, findStacks, projectDirs, proposal, settingFor } from './stack-packs/detect.mjs';
import { projectFiles } from './stack-packs/evidence.mjs';
import { recognise, stackFolders } from './stack-packs/recognise.mjs';
import { runPack, verifyCommands } from './stack-packs/run.mjs';
import { commandOf } from './stack-packs/tools.mjs';

const USAGE = `usage: ${COMMAND} stacks [list] | show <pack> | check [<pack>]   [--at <dir>] [--timeout seconds] [--json] [--plugins-dir <dir>]`;
/** The titles name defects, so the words say whether the defect was found. */
const LABEL = { clean: 'NOT FOUND', findings: 'FOUND', review: 'REVIEW', 'not-applicable': 'SKIPPED', 'could-not-measure': 'UNKNOWN' };
const VERDICT = {
  0: 'nothing was found',
  1: 'at least one finding',
  2: 'could not measure everything; see UNKNOWN above',
};
const PRINTED = 50;

/** The stack packs of the enabled plugins, the plugins on this machine, and what could not be loaded. */
export function stackPacks({ root, pluginsDir = null }) {
  const dir = pluginsDir ? path.resolve(pluginsDir) : defaultPluginsDir();
  const enabled = pluginsDir ? null : enabledPluginNames({ root });
  const loaded = loadEnabledPacks({ root, pluginsDir: dir, enabled });
  return {
    packs: loaded.packs.filter((p) => p.kind === 'stack'),
    plugins: pluginRoots(dir).map(({ name }) => ({ name, state: enabled === null || enabled.has(name) ? 'not loaded' : 'not enabled' })),
    problems: loaded.problems.filter((p) => p.level === 'error').map((p) => `${path.basename(p.file)}: ${p.message}`),
  };
}

/** `[{ file, name }]`: the configuration file of each state folder this project has, or of the one `init` would make. */
function configFiles(root) {
  const bases = stateBases(root);
  return (bases.length ? bases : [stateBase(root)]).map((base) => ({ file: path.join(base, 'config.json'), name: `${path.basename(base)}/config.json` }));
}
const configPlace = (root) => configFiles(root).map((f) => f.name).join(' and ');

/** A pack is chosen when every state folder names it (lib/strictest.mjs): a line for each one that only some name. */
function namedInPart(root) {
  const votes = configFiles(root).map(({ file, name }) => ({ name, packs: readConfig(root, { file }).config.stacks?.packs ?? [] }));
  const names = (id, has) => votes.filter((v) => v.packs.includes(id) === has).map((v) => v.name).join(' and ');
  return [...new Set(votes.flatMap((v) => v.packs))].filter((id) => names(id, false))
    .map((id) => `${id} is named in ${names(id, true)} and not in ${names(id, false)}: a pack is chosen when every state folder names it`);
}

/** What `init` prints. Detection is a help, not a step: when it fails it says so and init goes on. */
export function proposeStacks(root, options = {}) {
  try {
    const { packs, plugins } = stackPacks({ root, ...options });
    return proposal(findStacks(root, { packs, plugins }), configPlace(root));
  } catch (e) {
    return [`Stacks: not looked for (${clean(e.message, 200)}).`];
  }
}

/* ------------------------------------------------------------- options */

function options(argv, root) {
  const { values, positionals } = parseArgs({ args: argv, allowPositionals: true, options: {
    at: { type: 'string' }, timeout: { type: 'string' }, json: { type: 'boolean' }, 'plugins-dir': { type: 'string' },
  } });
  const [sub = 'list', ref = null, ...more] = positionals;
  const wants = { list: ref === null, show: ref !== null, check: true };
  if (!Object.hasOwn(wants, sub) || !wants[sub] || more.length) throw new Error(USAGE);
  if (values.timeout !== undefined && !/^[1-9]\d{0,4}$/.test(values.timeout)) throw new Error('--timeout must be a whole number of seconds');
  const top = fs.realpathSync(root);
  const wanted = path.resolve(root, values.at ?? '.');
  if (!fs.statSync(wanted, { throwIfNoEntry: false })?.isDirectory()) throw new Error('--at does not name a directory');
  const at = fs.realpathSync(wanted);
  const rel = path.relative(top, at);
  if (rel.startsWith('..') || path.isAbsolute(rel)) throw new Error('--at must be a directory of this project');
  return { sub, ref, json: values.json === true, top, at, rel: rel || '.', pluginsDir: values['plugins-dir'] ?? null, ...(values.timeout ? { timeoutMs: Number(values.timeout) * 1000 } : {}) };
}

/* ---------------------------------------------------------------- list */

function list(o, { packs, plugins, problems }) {
  const result = findStacks(o.at, { packs, plugins });
  const chosen = config(o.top).stacks?.packs ?? [];
  if (o.json) return { exitCode: problems.length ? 1 : 0, text: JSON.stringify({ ...result, chosen, problems }, null, 2) };
  const now = chosen.length ? [`Chosen for this project: ${chosen.join(', ')}`] : [];
  return { exitCode: problems.length ? 1 : 0, text: [...proposal(result, configPlace(o.top)), ...now, ...namedInPart(o.top),...problems.map((p) => `pack not loaded: ${p}`)].join('\n') };
}

/* ---------------------------------------------------------------- show */

/** What code of the project a pack runs: the text of pack.v6, null for none. An older pack with tools does not say. */
function runsCode({ stack }) {
  if (stack.runsCode !== undefined) return stack.runsCode;
  return stack.tools.length ? 'this pack does not say what code of this project its tools run. A tool reads the configuration of the project, which can be a program' : null;
}

function show(o, pack) {
  const { stack, boundary, header } = pack;
  const commands = verifyCommands(stack, o.at);
  if (o.json) return JSON.stringify({ pack: header, boundary, verify: commands, stack }, null, 2);
  const row = (x) => `  ${x.severity ? x.severity.padEnd(9) : ''}${x.id}: ${x.title}`;
  return [
    `${header.name} (${pack.id}, from ${pack.plugin})`, header.scope, '',
    'Commands that say whether this project works (shown, not run by the pack):',
    ...(commands.length ? commands.map((c) => `  ${c.kind.padEnd(9)} ${c.command}`) : ['  none that this project has']), '',
    'Support dates it reads from the dated table:', `  ${stack.lifecycle.join(', ') || 'none'}`, '',
    'Checks it runs:', ...stack.checks.map(row), '',
    "Static tools it runs, the project's own:", ...stack.tools.map((t) => `  ${t.id}: ${commandOf(t)}`), '',
    'Code of the project it runs:', `  ${runsCode(pack) ?? 'none'}`, '',
    'No tool reports these; a reader has to look, and what a model says about them is its reading:',
    ...stack.reading.flatMap((r) => [row(r), `            ${r.look}`]), '',
    ...(stack.idioms ? [`How this stack is written well: ${path.join(pack.pluginRoot, stack.idioms)}`, ''] : []),
    ...boundary.never.map((n) => `Never: ${n}`), ...boundary.notCovered.map((n) => `Not covered: ${n}`),
  ].join('\n');
}

/* --------------------------------------------------------------- check */

function findingLines(findings) {
  const lines = findings.slice(0, PRINTED).map((f) => {
    const at = f.location ? `${f.location.file}${f.location.line ? `:${f.location.line}` : ''}  ` : '';
    return `  ${f.severity.padEnd(8)} ${at}${f.title}`;
  });
  return findings.length > PRINTED ? [...lines, `  and ${findings.length - PRINTED} more: use --json`] : lines;
}

function asText(o, pack, r) {
  return [
    `${pack.header.name} in ${o.rel}`, '',
    ...r.items.map((i) => `  ${LABEL[i.status].padEnd(9)} ${i.id}: ${i.title}${i.findings ? ` (${i.findings})` : ''}${i.why ? `\n            ${i.why}` : ''}`),
    ...(r.findings.length ? ['', 'Findings:', ...findingLines(r.findings)] : []),
    '', `Not looked at by any tool, ${r.reading.length} to read (${COMMAND} stacks show ${pack.id}): ${r.reading.map((x) => x.id).join(', ')}`,
    '', `Result: ${VERDICT[r.exitCode]}${r.exitCode === 0 && r.items.some((i) => i.status === 'review') ? '; confirm what is marked REVIEW' : ''}${r.exitCode === 1 && r.items.some((i) => i.status === 'could-not-measure') ? '; something else could not be measured, see UNKNOWN above' : ''}.`,
  ].join('\n');
}

/** A clean answer about a directory that holds no such project would mean nothing. */
function notHere(o, pack) {
  const { files } = projectFiles(o.at);
  const { found } = recognise(pack.stack.detect, o.at, files, stackFolders(o.at, files));
  const dirs = projectDirs(found).map((d) => path.posix.join(o.rel.split(path.sep).join('/'), d));
  if (found.length && !dirs.length) return null;
  return dirs.length ? `${pack.id}: nothing in ${o.rel}, but there is in ${dirs.join(', ')}: run it with --at ${dirs[0]}` : `${pack.id}: nothing in ${o.rel} shows this stack`;
}

function chosenPacks(o, { packs, problems }) {
  const ids = o.ref ? [o.ref] : config(o.top).stacks?.packs ?? [];
  if (!ids.length) {
    const found = findStacks(o.at, { packs }).found.filter((f) => f.pack?.state === 'ready').map((f) => f.pack.id);
    throw new Error(`no pack is chosen for this project. ${namedInPart(o.top).map((line) => `${line}. `).join('')}${found.length ? `Name one (${found.join(', ')}), or add ${settingFor(found)} to ${configPlace(o.top)}` : 'None of the enabled packs matches it'}`);
  }
  return ids.map((id) => {
    const pack = packs.find((p) => p.id === id);
    if (!pack) throw new Error(`no enabled plugin has a stack pack "${id}"${problems.length ? ` (not loaded: ${problems.join('; ')})` : ''}`);
    return pack;
  });
}

async function check(o, found, errOut) {
  const reports = [];
  for (const pack of chosenPacks(o, found)) {
    const gap = notHere(o, pack);
    if (gap) throw new Error(gap);
    const code = runsCode(pack);
    if (code) errOut(pack.stack.runsCode ? `${pack.id} runs code of this project: ${code}` : `${pack.id}: ${code}.`);
    reports.push({ pack, ...await runPack(pack, { at: o.at, top: o.top, timeoutMs: o.timeoutMs }) });
  }
  const exitCode = [1, 2].find((c) => reports.some((r) => r.exitCode === c)) ?? 0;
  if (!o.json) return { exitCode, text: reports.map((r) => asText(o, r.pack, r)).join('\n\n') };
  const packs = reports.map(({ pack, ...r }) => ({ pack: pack.id, plugin: pack.plugin, ...r }));
  return { exitCode, text: JSON.stringify({ tool: `${COMMAND} stacks`, at: o.rel, exitCode, packs }, null, 2) };
}

/** Run the subcommand; returns the exit code. `out` and `errOut` take one string each. */
export async function stacksCommand(argv, { root, out = console.log, errOut = console.error } = {}) {
  try {
    const o = options(argv, root);
    const found = stackPacks({ root: o.top, pluginsDir: o.pluginsDir });
    const answer = o.sub === 'list' ? list(o, found) : o.sub === 'show' ? { exitCode: 0, text: show(o, chosenPacks(o, found)[0]) } : await check(o, found, errOut);
    out(answer.text);
    return answer.exitCode;
  } catch (e) {
    errOut(`could not measure: ${clean(e.message, 600)}`);
    return 2;
  }
}
