/**
 * What a test run can say (ROADMAP M94, third and fourth review): which edits it reaches, whether its
 * output shows a test at all, and whether the output speaks against a pass.
 *
 * A file belongs to the stacks that list its extension in data/stacks.json, and a test command to the
 * stacks that recognise its tool. `npm test` says nothing of `api/x.py`, nor of `src/a.lua`, which no
 * stack lists. A tool of no one language (make, bazel) and a command the project declares under
 * `verify.profiles` may test everything; settings and data (data/test-output.json) are of no language.
 *
 * A failure shown anywhere wins over any count, and a count is believed only from the command that
 * ran the tests, not from another one on its line. Pure functions. Node standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadStacks } from './stack-data.mjs';
import { unwrap } from './shell-classify.mjs';
import { outputVerdict } from './run-output.mjs';

export const OUTPUT_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'test-output.json');

let cached = null;
/** data/test-output.json, read and compiled. Throws when it cannot be read. */
function words() {
  if (cached) return cached;
  const raw = JSON.parse(fs.readFileSync(OUTPUT_FILE, 'utf8'));
  const compile = (list, flags) => list.map((s) => new RegExp(s, flags));
  cached = {
    failures: [...compile(raw.failures, 'mi'), ...compile(raw.failuresAsWritten, 'm')],
    noTestRan: compile(raw.noTestRan, 'mi'),
    unchanged: compile(raw.unchanged, 'mi'),
    doubtful: compile(raw.doubtful, 'mi'),
    printsOnly: new RegExp(raw.printsOnly, 'i'),
    testsRan: compile(raw.testsRan, 'm'),
    passingLine: new RegExp(raw.passingLine, 'gm'),
    mustShow: new Set(raw.mustShow),
    failsWithoutTests: new Set(raw.failsWithoutTests),
    buildDirs: { runners: new Set(raw.buildDirs.runners), names: new RegExp(raw.buildDirs.names, 'i') },
    neutralFormats: new Set(raw.neutralFormats),
    neutralNames: new Set(raw.neutralNames),
  };
  return cached;
}

/** Tools that run a script of the project: their exit code is the script's, whatever it does. */
const RUNS_SCRIPTS = new Set(['npm', 'pnpm', 'yarn', 'make', 'just', 'task', 'composer', 'rake', 'tox', 'nox', 'turbo', 'nx', 'lerna']);

/** The program that runs the tests, without what wraps it (`npx jest` is `jest`), and its first word. */
function toolOf(command, data) {
  const all = String(command).split(/\s+/);
  const [name, args] = unwrap(all[0].split('/').at(-1), all.slice(1), data);
  return { tool: name, args, first: args.find((a) => !a.startsWith('-')) ?? '' };
}

/** The file extensions a test command speaks for; null when they may be all. */
function extensionsOf(command, data) {
  const { tool } = toolOf(command, data);
  const ids = new Set(data.patterns.filter((p) => p.kind === 'test' && p.name === tool).map((p) => p.stack));
  const stacks = data.stacks.filter((s) => ids.has(s.id));
  if (!stacks.length || stacks.some((s) => !Array.isArray(s.extensions))) return null;
  return new Set(stacks.flatMap((s) => s.extensions));
}

/** The directory whose code a run tests: `cd build && ctest` tests the project around `build`. */
function testedDir(run, data) {
  if (!run.dir || run.dir === run.checkout) return '';
  const { runners, names } = words().buildDirs;
  const parts = run.dir.split('/');
  if (!names.test(parts.at(-1)) || !runners.has(toolOf(run.command, data).tool)) return run.dir;
  const around = parts.slice(0, -1).join('/');
  return around === run.checkout ? '' : around;
}

/** Can this run have tested this file: its directory holds the file, and its stack knows the file's language? */
export function reaches(run, edit, data = loadStacks()) {
  const dir = testedDir(run, data);
  if (dir && typeof edit.rel === 'string' && !edit.rel.startsWith(`${dir}/`)) return false;
  const name = String(edit.rel ?? edit.file ?? '');
  if (run.kind !== 'test' || run.declared || !name || name.endsWith('/')) return true; // `git apply`: which files is not known
  const known = extensionsOf(run.command, data);
  if (known === null) return true;
  const base = name.split('/').at(-1).toLowerCase();
  const { neutralFormats, neutralNames } = words();
  const ext = /[^.]\.([a-z0-9+]{1,12})$/.exec(base)?.[1];
  if (ext) return known.has(ext) || (neutralFormats.has(ext) && !data.stacks.some((s) => s.extensions?.includes(ext)));
  return base.startsWith('.') || neutralNames.has(base);
}

// eslint-disable-next-line no-control-regex
const COLOUR = /\u001b\[[\d;]{0,20}[A-Za-z]/g;
/** The end of the output, where a summary is, without its colours. */
const plain = (output) => String(output ?? '').slice(-64 * 1024).replace(COLOUR, '');

const FAILURES = /\b[1-9]\d{0,8} (?:tests? )?(?:failed|failing|failures?|errors?)\b/i;
/** Does the output count a failure of any kind, a log line included? Weaker than `speaksAgainst`. */
export const speaksOfFailure = (output) => FAILURES.test(plain(output));

/** Every script npm or pnpm says that it starts: `> demo@1.0.0 test` and, on the next line, `> node --test`. */
const STARTED = /^> \S[^\n]{0,300}\n> ([^\n]{1,1000})$/gm;
/**
 * Why a run that ended with 0 is no proof for a stop the gate has always refused (lib/earlier-refusals.mjs);
 * null when nothing speaks against it. Stricter than `speaksAgainst`: here a doubt costs nobody a stop that went through before.
 */
export function doubtsPass(output) {
  const { doubtful, printsOnly } = words();
  const text = plain(output);
  if (doubtful.some((re) => re.test(text))) return 'its output speaks of a failure';
  const scripts = [...text.matchAll(STARTED)].map((m) => m[1]);
  const prints = (script) => script.split(/&&|\|\||[;|]/).every((step) => printsOnly.test(step.trim()));
  return scripts.length && scripts.every(prints) ? 'its scripts only print' : null;
}

/** What may come before a count and after it: `All 12 tests passed!`, not `abc1234 12 tests passed earlier`. */
const LEAD = /^[^\w]*(?:(?:all|tests?|specs?|suites?|results?|summary|total|run|ran|with|\d{1,9} (?:skipped|todo|pending|ignored|total|failed|errors?|warnings?))\b[^\w]*){0,4}$/i;
const TAIL = /^[ \t]*(?:$|[^\w\s]|(?:in|of|out|and|after)\b)/i;

/** Does the text hold a line that counts tests that passed, in the words of a runner nobody knows? */
export function countsATest(text, data = loadStacks()) {
  const patterns = [...data.testsRan_, ...words().testsRan];
  return plain(text).split('\n').some((whole) => {
    const line = whole.slice(0, 1000);
    if (/# (?:SKIP|TODO)\b/i.test(line)) return false;
    return patterns.some((re) => {
      const m = re.exec(line);
      return m !== null && (re.source.startsWith('^') || !/^\d/.test(m[0]) || (LEAD.test(line.slice(0, m.index)) && TAIL.test(line.slice(m.index + m[0].length))));
    });
  });
}

/**
 * What the output of a run that ended with 0 says against it; null when nothing does.
 * @returns {{problem: string, failed: boolean}|null} failed: it shows a failure, not only that no test ran
 */
export function speaksAgainst(run, output, data = loadStacks()) {
  const { failures, noTestRan, passingLine } = words();
  const text = plain(output);
  const rest = text.replace(passingLine, '');
  if (failures.some((re) => re.test(rest))) return { problem: 'its output shows a failed test or step', failed: true };
  if (noTestRan.some((re) => re.test(rest)) && outputVerdict({ ...run, ownOutput: true }, text, data).positive !== true) return { problem: 'its output says that no test ran', failed: false };
  return null;
}

/** The script a package tool runs: `npm t` is `test`, `npm run unit` is `unit`. */
export function scriptOf(args) {
  const named = args.filter((a) => !a.startsWith('-'));
  const name = /^run(?:-script)?$/.test(named[0] ?? '') ? named[1] : named[0];
  return /^(?:t|tst)$/.test(name ?? '') ? 'test' : name ?? '';
}

/** Where npm and pnpm name the script they start: `> demo@1.0.0 test`. */
const bannersOf = (script, text) => (script ? [...text.matchAll(new RegExp(`^> (?:\\S{1,200} )?${script.replace(/[^\w:-]/g, '\\$&')}(?: \\S{1,300})?$`, 'gm'))] : []);

/**
 * The part of the output that only this run can have printed; null when it cannot be told apart.
 * `beside`: how many lines at each end another command may have printed. `neighbour`: another command
 * of the line may print a count, before the run or after it (`until`: the script that one runs, null
 * when it runs none). What follows the banner of the run and comes before that of the next is its own.
 */
function ownPart({ shown, beside, neighbour, command }, text, data) {
  if (shown) {
    const lines = text.split('\n');
    return lines.slice(beside?.before ?? 0, Math.max(beside?.before ?? 0, lines.length - (beside?.after ?? 0))).join('\n');
  }
  if (!neighbour) return text;
  const script = scriptOf(toolOf(command, data).args);
  let end = text.length;
  if (neighbour.until !== undefined) {
    const next = neighbour.until === script ? undefined : bannersOf(neighbour.until, text)[0];
    if (!next) return null;
    end = next.index;
  }
  const start = bannersOf(script, text.slice(0, end)).at(-1);
  return start ? text.slice(start.index + start[0].length, end) : null;
}

/**
 * Does an exit code of 0 come with no sign of a test? A script of the project must show one in what it
 * printed itself, because nobody read what the script does; so must a runner that always prints a
 * summary, or that exits with 0 when it finds no test. Any other runner need only have printed
 * something. Output that went elsewhere shows nothing: the exit code is the proof only for a runner
 * that fails when it finds no test.
 * @param {{command: string, runner: string|null, ownOutput: boolean, shown: string|null, neighbour: object|null}} run
 * @param {string} output  what the call printed
 */
export function showsNoTest(run, output, data = loadStacks()) {
  const text = plain(output);
  const { mustShow, failsWithoutTests, unchanged } = words();
  const { tool, first } = toolOf(run.command, data);
  const script = RUNS_SCRIPTS.has(tool) || ((tool === 'bun' || tool === 'deno') && first !== 'test');
  const zeroProves = failsWithoutTests.has(tool) && !/pass-?with-?no-?tests/i.test(run.command);
  if (!run.ownOutput && !run.shown) return !zeroProves;
  if (unchanged.some((re) => re.test(text))) return true;
  if (!script && !mustShow.has(tool) && !data.runnerPatterns[run.runner]?.alwaysPrints) return text.trim() === '' || /^\s*\(\w+ completed with no output\)\s*$/.test(text);
  const own = script ? ownPart(run, text, data) : text;
  if (own === null) return true;
  return !(outputVerdict({ ...run, ownOutput: true }, own, data).positive === true || ((script || zeroProves || !run.neighbour) && countsATest(own, data)));
}
