/**
 * Stack detection and command classification, driven by data/stacks.json (ROADMAP M94,
 * REQ-ECCA-005, REQ-ECCS-011).
 *
 *   loadStacks()                 the data, with its command patterns compiled
 *   detectStacks(root, data)     the stacks whose marker files sit at the project root; with a third
 *                                argument, the names of the files of any folder, read from no disk
 *   markerOf(stack, names)       the file among those names that shows the stack
 *   verifyProfile(root, cfg)     the project's test, build, lint and typecheck commands:
 *                                detected from the data, replaced kind by kind by `verify.profiles`
 *   commandEvents(line, ctx)     what a shell line ran, in order: verification commands by kind,
 *                                and file writes (lib/switchboard-write.mjs, ROADMAP M82)
 *   parseTestCounts / failedTestIds   a known runner's output; null or [] for an unknown one
 *   verifyProfileCheck(root, cfg)     the `emberdoor doctor` line
 *
 * Nothing here guesses. A stack with no marker is not detected, a kind with no command is
 * absent, a runner the data does not name yields no counts, and an exit code a later command
 * of the same line can hide is reported as masked. Node standard library only.
 *
 * The parts: lib/stack-data.mjs (the data), lib/shell-classify.mjs and lib/shell-run.mjs (what a
 * line ran), lib/shell-edits.mjs (which writes are edits), lib/run-output.mjs (runner output).
 */
import fs from 'node:fs';
import path from 'node:path';
import { tokenize, parse, commandName } from './switchboard-write.mjs';
import { KINDS, isObject, loadStacks, stacksFor } from './stack-data.mjs';
import { headOf } from './shell-classify.mjs';

export { KINDS, RUN_KINDS, STACKS_FILE, loadStacks, stacksFor } from './stack-data.mjs';
export { commandEvents } from './shell-run.mjs';
export { isNonCode, ignoredTarget } from './shell-edits.mjs';
export { parseTestCounts, failedTestIds } from './run-output.mjs';

const MAX_READ = 512 * 1024;
const MAX_COMMAND = 500;

/* ------------------------------------------------------------------ the stack-neutral rule */

const MAX_WORKFLOWS = 20;
const MAX_CHECKS = 200;

/** The shell text of every `run:` step of a GitHub workflow and every `script:` item of a GitLab pipeline. */
function ciCommands(text, gitlab) {
  const lines = text.split(/\r?\n/);
  const out = [];
  const indentOf = (l) => l.length - l.trimStart().length;
  for (let i = 0; i < lines.length; i += 1) {
    const m = gitlab ? /^(\s*)script:\s*$/.exec(lines[i]) : /^(\s*)(?:-\s+)?run:\s*(.*)$/.exec(lines[i]);
    if (!m) continue;
    const base = indentOf(lines[i]) + (/^\s*-\s/.test(lines[i]) ? 2 : 0);
    const value = gitlab ? '|' : m[2].trim();
    if (value && !/^[|>][+-]?\d*$/.test(value)) { out.push(value.replace(/^(['"])(.*)\1$/, '$2')); continue; }
    if (!value) continue; // `run:` as a mapping key (defaults.run), not a step
    const block = [];
    for (i += 1; i < lines.length && (!lines[i].trim() || indentOf(lines[i]) > base - (gitlab ? 1 : 0)); i += 1) {
      if (gitlab && indentOf(lines[i]) <= base && !/^\s*-\s/.test(lines[i])) break;
      const text = gitlab ? lines[i].replace(/^\s*-\s+/, '').replace(/^(['"])(.*)\1$/, '$2') : lines[i].trim();
      if (!text.startsWith('#')) block.push(text); // a shell comment is not a step
    }
    i -= 1;
    out.push(value.startsWith('>') ? block.join(' ') : block.join('\n'));
  }
  return out;
}

/**
 * The checks a project with no recognised stack defines for itself: the commands its CI runs.
 * Set-up commands (`neutral.ignore` in the data) and steps named by a word of `neutral.notChecks`
 * (deploy, init, configure, apply…) are not checks. Each is `{name, args, kind,
 * command, source}`; kind is told from the words of the command, or is `check`.
 */
export function projectChecks(root, data = loadStacks()) {
  const files = [];
  try {
    const dir = path.join(root, '.github', 'workflows');
    for (const name of fs.readdirSync(dir).filter((n) => /\.ya?ml$/.test(n)).sort().slice(0, MAX_WORKFLOWS)) files.push([path.join(dir, name), `.github/workflows/${name}`, false]);
  } catch { /* no workflows */ }
  files.push([path.join(root, '.gitlab-ci.yml'), '.gitlab-ci.yml', true]);
  const ignore = new Set(data.neutral?.ignore ?? []);
  const words = data.neutral?.kindWords ?? {};
  const checks = [];
  const seen = new Set();
  for (const [file, source, gitlab] of files) {
    const text = readSmall(file);
    if (text === null) continue;
    for (const shell of ciCommands(text, gitlab)) {
      let segments;
      try { ({ segments } = tokenize(shell)); } catch { continue; }
      for (const ws of segments) {
        const seg = parse(ws);
        // A step that cannot run outside the pipeline is not something a session can run to verify.
        if (!/^[A-Za-z][A-Za-z0-9_.-]*$/.test(seg.name) || !/^(?:\.{0,2}\/)?[A-Za-z0-9_.\/-]+$/.test(ws.find((w) => commandName(w) === seg.name) ?? '') || ws.some((w) => /[`$()]/.test(w) || /^[?:+<>=!]+$/.test(w)) || ignore.has(seg.name) || ignore.has(`${seg.name} ${seg.operands[0] ?? ''}`.trim()) || ignore.has(`${seg.name} ${seg.args.slice(0, 2).join(' ')}`)) continue;
        if (seg.args.some((x) => x === '--version' || x === '--help' || x === 'install' || x === 'login')) continue;
        const command = [seg.name, ...seg.args].join(' ').slice(0, MAX_COMMAND);
        if (seen.has(command) || checks.length >= MAX_CHECKS) continue;
        seen.add(command);
        const tokens = new Set(command.toLowerCase().split(/[^a-z0-9-]+/).flatMap((t) => [t, ...t.split('-')]));
        // A step proves what it does: `terraform init`, `./configure` or `kubectl apply -f test.yaml` is not a test (review finding N5).
        const named = new Set([seg.name, ...seg.operands.slice(0, 2)].join(' ').toLowerCase().split(/[^a-z0-9-]+/).flatMap((w) => [w, ...w.split('-')]));
        if ([...named].some((w) => data.notChecks_?.has(w))) continue;
        const kind = KINDS.find((k) => (words[k] ?? []).some((w) => tokens.has(w))) ?? 'check';
        checks.push({ name: seg.name, raw: headOf(ws).raw, args: seg.args, kind, command, source });
      }
    }
  }
  return checks;
}

/* ------------------------------------------------------------------ detection */

function readSmall(file) {
  try {
    const stat = fs.statSync(file);
    if (!stat.isFile() || stat.size > MAX_READ) return null;
    return fs.readFileSync(file, 'utf8');
  } catch {
    return null;
  }
}

function holds(root, when) {
  if (!when) return true;
  if (Array.isArray(when.any)) return when.any.some((w) => holds(root, w));
  if (when.json) {
    const text = readSmall(path.join(root, when.json));
    if (text === null) return false;
    try {
      let node = JSON.parse(text);
      for (const key of String(when.path).split('.')) node = isObject(node) ? node[key] : undefined;
      return typeof node === 'string' ? node.trim() !== '' : node !== undefined && node !== null;
    } catch {
      return false;
    }
  }
  if (when.text) return (readSmall(path.join(root, when.text)) ?? '').includes(when.contains);
  if (when.line) {
    const text = readSmall(path.join(root, when.line));
    return text !== null && new RegExp(when.matches, 'm').test(text);
  }
  if (when.file) return fs.existsSync(path.join(root, when.file));
  return false;
}

const namesIn = (root) => { try { return fs.readdirSync(root); } catch { return []; } };

/** The file among `names` that shows the stack: the first marker of the data that one has, first by name; or undefined. */
export function markerOf(stack, names) {
  const shows = (m) => (m.startsWith('*.') ? names.filter((n) => n.endsWith(m.slice(1))).sort()[0] : names.find((n) => n === m));
  return stack.markers.map(shows).find((n) => n !== undefined);
}

/**
 * The stacks of data/stacks.json whose marker sits at `root`, in data order. A caller that has a list of
 * files of its own, such as the one of git, gives the `names` of a folder, and nothing is read.
 */
export function detectStacks(root, data = loadStacks(), names = namesIn(root)) {
  return data.stacks.filter((s) => markerOf(s, names) !== undefined);
}

function stackCommands(root, stack) {
  const vars = {};
  for (const [name, spec] of Object.entries(stack.vars ?? {})) {
    vars[name] = (spec.when ?? []).find((w) => holds(root, w))?.value ?? spec.default;
  }
  const out = {};
  for (const [kind, entries] of Object.entries(stack.profile ?? {})) {
    const entry = entries.find((e) => holds(root, e.when));
    if (entry) out[kind] = entry.cmd.replace(/\{(\w+)\}/g, (_, v) => vars[v] ?? `{${v}}`);
  }
  return out;
}

/**
 * What "verified" means in this project, in the order it is decided:
 *   1. `verify.profiles.<kind>`: the commands the project declares. They replace anything detected.
 *   2. a recognised stack: one of `verify.stacks`, then one of data/stacks.json.
 *   3. neither ("project-checks"): the commands the project's CI runs (projectChecks).
 *   4. none of those ("not-detected"): the gate cannot say what a check is here. It warns and
 *      records could-not-measure; it does not block and it does not pass in silence.
 * status: "detected" | "configured" | "project-checks" | "not-detected".
 */
export function verifyProfile(root, cfg = {}, base = loadStacks()) {
  const data = stacksFor(cfg, base);
  const stacks = detectStacks(root, data);
  const commands = Object.fromEntries(KINDS.map((k) => [k, []]));
  for (const stack of stacks) {
    for (const [kind, cmd] of Object.entries(stackCommands(root, stack))) if (KINDS.includes(kind) && !commands[kind].includes(cmd)) commands[kind].push(cmd);
  }
  const configured = [];
  const profiles = isObject(cfg?.verify?.profiles) ? cfg.verify.profiles : {};
  for (const kind of KINDS) {
    if (Array.isArray(profiles[kind]) && profiles[kind].length) { commands[kind] = [...profiles[kind]]; configured.push(kind); }
  }
  // The stack-neutral rule applies only where nothing else says what a check is.
  const checks = !stacks.length && !configured.length ? projectChecks(root, data) : [];
  const status = stacks.length ? 'detected' : configured.length ? 'configured' : checks.length ? 'project-checks' : 'not-detected';
  return { status, stacks: stacks.map((s) => s.id), commands, configured, checks, data };
}

/* ------------------------------------------------------------------ doctor */

/**
 * The `emberdoor doctor` line: what the completion gate accepts as verification here. An unknown
 * stack is a state to report, not a failure to measure: the line is could-not-measure only when
 * the data itself cannot be read.
 */
export function verifyProfileCheck(root, cfg = {}) {
  let profile;
  try {
    profile = verifyProfile(root, cfg);
  } catch (err) {
    return { status: 'cnm', label: `verify profile: could-not-measure — data/stacks.json cannot be read (${err.message})` };
  }
  const how = 'declare the commands: "verify": { "profiles": { "test": ["<command>"] } } in .emberdoor/config.json (or a whole stack under "verify": { "stacks": [...] })';
  const lines = KINDS.filter((k) => profile.commands[k].length).map((k) => `${k}: ${profile.commands[k].join(' | ')}${profile.configured.includes(k) ? ' (verify.profiles)' : ''}`);
  if (profile.status === 'not-detected') {
    return { status: 'note', label: 'verify profile: not detected — no declared command, no known stack and no CI step to go by; a completion claim is recorded as `completed`, never as `verified`; only a phrase such as "all tests pass" is refused', detail: how };
  }
  if (profile.status === 'project-checks') {
    const shown = profile.checks.slice(0, 8).map((c) => `${c.kind}: ${c.command} (${c.source})`);
    return { status: 'ok', label: `verify profile: no known stack; accepts the ${profile.checks.length} check(s) this project's CI runs`, detail: [...shown, profile.checks.length > 8 ? `… and ${profile.checks.length - 8} more` : '', `to be exact, ${how}`].filter(Boolean).join('\n') };
  }
  const name = profile.stacks.length ? profile.stacks.join(', ') : 'declared';
  if (!profile.commands.test.length) {
    return { status: 'note', label: `verify profile: ${name} — no test command; a "done" claim needs one`, detail: [...lines, how].join('\n') };
  }
  return { status: 'ok', label: `verify profile: ${name} (${KINDS.filter((k) => profile.commands[k].length).join(', ')})`, detail: lines.join('\n') };
}
