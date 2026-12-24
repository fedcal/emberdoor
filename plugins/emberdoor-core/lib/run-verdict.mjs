/**
 * What the verification runs of a turn say together (ROADMAP M94, reviews of 2026-12-24): the
 * latest conclusive run decides, and a pass clears a failure only when the same tool ran in the same
 * directory, at least as widely. "`npm test` passed, then exited 1" is not verified, and neither is
 * `npm test` beside a `pytest` that fails: what one suite says of another is not known. Pure functions. Node standard library only.
 */
import { loadStacks } from './stack-data.mjs';
import { unwrap } from './shell-classify.mjs';

/** The run ended well: its exit code says so, or its runner's own summary where a pipe hid the code. */
export const passed = (r) => !r.masked && (r.exitCode === 0 || r.provedBy === 'output');
/** Exit code 0 with no test in sight and no word of a failure: too little to verify anything, enough to say that an earlier failure is over. */
export const endedWell = (r) => r.maskedBy === 'unshown' && r.exitCode === 0 && r.showsFailure !== true && r.failureWord !== true;
/** The run reported failures. One that never started (126, 127) reported nothing about the code. */
export const failed = (r) => r.failedOutput === true || (Number.isInteger(r.exitCode) && r.exitCode !== 0 && r.exitCode !== 126 && r.exitCode !== 127);

const FILTER = /^(?:-k|-t|-g|-run|--run|--grep|--filter|--tests|--testNamePattern|--testPathPattern|--test-name-pattern|--only|--spec|--include)(?:=|$)|^-Dtest=|^-run=|::/;
/** Options whose value is a path that selects no test. */
const TAKES_PATH = /^(?:--(?:config|configfile|prefix|cwd|dir|directory|rootdir|manifest-path|import|require|loader|reporter|output|junitxml|cov|cov-report|test-reporter|test-reporter-destination|env-file)|-c|-C|-f|-r|-o)$/;
/** Options that choose which suite of the tool runs. */
const CONFIG = /^(?:--config|--configfile|--project|-c)(?:=(.*))?$/;
const REDIRECT = /^(?:\d*|&)[<>]/;
const PACKAGE_TOOLS = new Set(['npm', 'pnpm', 'yarn', 'bun']);
const RUNS_SCRIPTS = new Set(['npm', 'pnpm', 'yarn', 'bun', 'make', 'just', 'task']);
const SCRIPT_BEFORE = /^(?:run|run-script|just|task|make)$/;
/** Goals that run the tests and then more: they cover `test`, and `test` does not cover them. */
const WIDER_GOALS = new Set(['verify', 'install', 'integration-test', 'check']);
const RUNS_GOALS = /^(?:mvnw?|gradlew?)$/;
/** Does this word name a set of tests that is not the plain `test` one? */
const isSuite = (tool, before, w) => (RUNS_GOALS.test(tool) ? WIDER_GOALS.has(w)
  : RUNS_SCRIPTS.has(tool) && /^[^-<>]/.test(w) && w !== 'test' && (SCRIPT_BEFORE.test(before) || /^(?:test:|e2e)/.test(w)));
const EVERYTHING = /^(?:\.\/?(?:\.\.\.)?|\/\/\.\.\.)$/;
const MAX_TEXT = 4096;
const MAX_STARS = 32;

let own = null;
/** The words that belong to the tools themselves (`run`, `test`, `exec`): they select nothing. */
function toolWords() {
  if (!own) {
    const data = loadStacks();
    own = new Set([...data.patterns.flatMap((p) => [p.name, ...p.rest]), ...data.wrappers.flat(), 'run', 'exec', 'test', 't', 'tst']);
  }
  return own;
}

/**
 * What a test command selects: `places` (files, directories, globs, packages) and whether a filter
 * picks tests by name. A word the tools do not know as their own narrows the run (`npm test --
 * parser`, `-w web`), so it is a place too. `suite`: the script of the project it runs, when that is
 * not the plain `test` one, or the configuration it names; what another one covers is not known.
 * `tool`: the program that runs the tests, without what wraps it (`npx jest` is `jest`).
 */
function selection(command) {
  const words = String(command).split(/\s+/);
  const tool = words[0].split('/').at(-1);
  const runs = unwrap(tool, words.slice(1), loadStacks())[0].replace(RUNS_GOALS, (t) => t.replace(/w$/, '')) || tool;
  const places = [];
  let filtered = false;
  let suite = null;
  for (let i = 1; i < words.length; i += 1) {
    const w = words[i].replace(/^['"]|['"]$/g, '');
    if (REDIRECT.test(w)) { if (/[<>]$/.test(w)) i += 1; continue; }
    if (w === '-m' && /^python/.test(tool)) { i += 1; continue; } // `python -m pytest` names a module, not a marker
    const config = CONFIG.exec(w);
    if (config) { suite = `${suite ?? ''} ${config[1] ?? words[i + 1] ?? ''}`; if (config[1] === undefined) i += 1; continue; }
    if (TAKES_PATH.test(w)) { i += 1; continue; }
    if (/^--filter(?:=|$)/.test(w) && PACKAGE_TOOLS.has(tool)) { places.push(w.split('=')[1] ?? words[i + 1] ?? ''); if (!w.includes('=')) i += 1; continue; } // a package, not a test
    if ((FILTER.test(w) && tool !== 'make') || w === '-m' || (w === '--test' && tool === 'cargo')) filtered = true;
    if (suite === null && !places.length && isSuite(tool, words[i - 1], w)) { suite = w; continue; }
    if (w === '' || w.startsWith('-') || EVERYTHING.test(w) || toolWords().has(w) || /^\d+$/.test(w)) continue;
    places.push(w.split('::')[0].replace(/^\.\//, '').replace(/\/(?:\.\.\.)?$/, ''));
  }
  return { places, filtered, suite, tool: runs };
}

/** Did the command run less than a suite: single files, or tests picked by name? */
export function isNarrow(command) {
  const { places, filtered, tool } = selection(command);
  if (/^(?:python\d?|node(?:js)?|deno|bun|ruby|php)$/.test(tool) && !/\s--?test\b/.test(command)) return false; // a script that runs tests: how many is not said
  return filtered || (places.length > 0 && places.every((p) => /\.[A-Za-z0-9]{1,5}$/.test(p) && !/[*{]/.test(p)));
}

/** Options that choose neither which tests run nor where. */
const HARMLESS = /^(?:-v+|-q+|-s|-B|-race|--race|-j\d*|--(?:verbose|quiet|silent|coverage|ci|locked|offline|frozen|release|workspace|all|all-features|all-targets|parallel|batch-mode|output-on-failure|no-(?:cov|cache|color|daemon|watch|coverage|fail-fast|restore|build|interaction)|run|test|noEmit|pretty)|--(?:color|colors|reporter|test-reporter|tb|cov|cov-report|durations|watch|watchAll|log-level|console)=\S*)$/;
/** Variables that change how a run prints, not what it runs. */
const HARMLESS_ENV = /^(?:CI|NODE_ENV|TZ|LANG|LC_ALL|(?:NO|FORCE)_COLOR|PYTHONUNBUFFERED|RUST_BACKTRACE)$/;

/** The words of a command without its quotes and redirections, to compare one command with another. */
function plainWords(command) {
  const words = String(command).trim().split(/\s+/);
  const out = [];
  for (let i = 0; i < words.length; i += 1) {
    if (REDIRECT.test(words[i])) { if (/[<>]$/.test(words[i])) i += 1; continue; }
    out.push(words[i].replace(/^['"]|['"]$/g, ''));
  }
  return out.join(' ');
}

/** Is it a command of the project's stack, word for word, run from the top of the checkout? */
const asDeclared = (run, declared) => run.atRoot !== false && declared.some((d) => d.kind === run.kind && plainWords(d.cmd) === plainWords(run.command));

/**
 * Did this run cover all there is of its kind? Only when it is a command the project names itself (`own`),
 * one its stack declares (`declared`, data/stacks.json) run as written from the top of the checkout, or
 * nothing in it selects: a word or an option not known to be harmless may. `python -m unittest a.B`, `ctest -R x`,
 * `just test one` and `tox -e py312` say no here without a rule of their own.
 */
export function isWhole(run, own = [], declared = []) {
  if ((run.env ?? []).some((name) => !HARMLESS_ENV.test(name))) return false;
  if (own.includes(run.command) || asDeclared(run, declared)) return true;
  const { places, filtered, suite } = selection(run.command);
  const known = run.command.split(/\s+/).slice(1).every((w, i, all) => !w.startsWith('-') || HARMLESS.test(w) || w === '--' || (w === '-m' && /unittest|pytest/.test(all[i + 1] ?? '')));
  return known && !filtered && places.length === 0 && (run.kind !== 'test' || suite === null || WIDER_GOALS.has(suite));
}

/** Does a glob match the whole text? `**` crosses directories. One pass over the text per piece of the glob: no backtracking. */
function globMatch(glob, text) {
  const pieces = glob.split(/(\*\*\/|\*{2,}|\*)/).filter(Boolean);
  if (pieces.length > 2 * MAX_STARS || text.length > MAX_TEXT) return false; // more than a real glob has: the failure stands
  let at = new Set([0]);
  for (const piece of pieces) {
    const next = new Set();
    if (!piece.startsWith('*')) { for (const i of at) if (text.startsWith(piece, i)) next.add(i + piece.length); }
    else if (at.size) {
      let open = false;
      for (let i = 0; i <= text.length; i += 1) {
        if (at.has(i)) { open = true; next.add(i); }
        else if (piece === '**/' ? open && text[i - 1] === '/' : open) next.add(i);
        if (piece === '*' && text[i] === '/') open = false;
      }
    }
    at = next;
  }
  return at.has(text.length);
}
const covers = (wide, place) => wide === place || (wide.includes('*') ? globMatch(wide, place) : place.startsWith(`${wide}/`));

/** Do these passes together say that what `earlier` ran is now well? The same command does, one that ran all of it, or several that ran each part. */
function cleared(earlier, laters) {
  const there = laters.filter((r) => (r.dir ?? '') === (earlier.dir ?? ''));
  if (there.some((r) => r.command === earlier.command)) return true;
  const { places, suite, tool } = selection(earlier.command);
  const wide = there.map((r) => selection(r.command)).filter((s) => s.tool === tool && !s.filtered && (s.suite === suite || (suite === null && WIDER_GOALS.has(s.suite))));
  if (wide.some((s) => !s.places.length)) return true;
  return places.length > 0 && places.every((p) => wide.some((s) => s.places.some((w) => covers(w, p))));
}

/** Does a pass of `later` say that what `earlier` ran is now well? */
export const clears = (later, earlier) => cleared({ command: earlier }, [{ command: later }]);

/** The last of these runs that `holds` picks and no later pass cleared. */
export const uncleared = (mine, holds) => mine.findLast((r, i) => holds(r) && !cleared(r, mine.slice(i + 1).filter((p) => (passed(p) || endedWell(p)) && p.kind === r.kind)));

/** The failure no later pass cleared, among the runs of the given kinds; null when there is none. */
export function standingFailure(runs, kinds) {
  const mine = runs.filter((r) => kinds.includes(r.kind) && r.startedAfterLastEdit);
  return uncleared(mine, failed) ?? null;
}
