/**
 * What the verification runs of a turn say together (ROADMAP M94, review of 2026-12-24, B1): the
 * latest conclusive run decides, and a narrower pass never clears a wider failure. "`npm test`
 * passed, then exited 1" is not verified, and neither is one file that passes beside a full suite
 * that fails. Pure functions. Node standard library only.
 */

/** The run ended well: its exit code says so, or its runner's own summary where a pipe hid the code. */
export const passed = (r) => !r.masked && (r.exitCode === 0 || r.provedBy === 'output');
/** The run reported failures. One that never started (126, 127) reported nothing about the code. */
export const failed = (r) => r.failedOutput === true || (Number.isInteger(r.exitCode) && r.exitCode !== 0 && r.exitCode !== 126 && r.exitCode !== 127);

const FILTER = /^(?:-k|-t|-g|-run|--run|--grep|--filter|--tests|--testNamePattern|--testPathPattern|--test-name-pattern|--only|--spec|--include)(?:=|$)|^-Dtest=|^-run=|::/;
/** Options whose value is a path that selects no test. */
const TAKES_PATH = /^(?:--(?:config|configfile|prefix|cwd|dir|directory|rootdir|manifest-path|project|import|require|loader|reporter|output|junitxml|cov|cov-report|test-reporter|test-reporter-destination|env-file)|-c|-C|-f|-r|-p|-o)$/;
const REDIRECT = /^(?:\d*|&)[<>]/;
const PLACE = /[\\/*]|\.[A-Za-z]{1,5}$/;
const EVERYTHING = /^\.\/?(?:\.\.\.)?$/;

/** What a test command selects: `places` (files, directories, globs) and whether a filter picks tests by name. */
function selection(command) {
  const words = String(command).split(/\s+/);
  const tool = words[0].split('/').at(-1);
  const places = [];
  let filtered = false;
  for (let i = 1; i < words.length; i += 1) {
    const w = words[i].replace(/^['"]|['"]$/g, '');
    if (REDIRECT.test(w)) { if (/[<>]$/.test(w)) i += 1; continue; }
    if (w === '-m' && /^python/.test(tool)) { i += 1; continue; } // `python -m pytest` names a module, not a marker
    if (TAKES_PATH.test(w)) { i += 1; continue; }
    if (FILTER.test(w) || w === '-m' || (w === '--test' && tool === 'cargo')) filtered = true;
    if (!w.startsWith('-') && PLACE.test(w.split('::')[0]) && !EVERYTHING.test(w)) places.push(w.split('::')[0].replace(/^\.\//, '').replace(/\/(?:\.\.\.)?$/, ''));
  }
  return { places, filtered };
}

const globbed = (glob) => new RegExp(`^${glob.split(/(\*{1,2}\/?)/).map((s) => (s === '**/' ? '(?:[^/]+/)*' : s.startsWith('**') ? '.*' : s.startsWith('*') ? `[^/]*${s.slice(1)}` : s.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))).join('')}$`);
// More wildcards than a real glob has are not matched: the cost stays bounded, and the failure stands.
const covers = (wide, place) => wide === place || (wide.includes('*') ? wide.split('*').length <= 6 && globbed(wide.replace(/\*{3,}/g, '**')).test(place) : place.startsWith(`${wide}/`));

/** Does a pass of `later` say that what `earlier` ran is now well? Only the same command, or one that ran all of it, does. */
export function clears(later, earlier) {
  if (later === earlier) return true;
  const wide = selection(later);
  if (wide.filtered) return false;
  if (!wide.places.length) return true;
  const { places } = selection(earlier);
  return places.length > 0 && places.every((p) => wide.places.some((w) => covers(w, p)));
}

/** The failure no later pass cleared, among the runs of the given kinds; null when there is none. */
export function standingFailure(runs, kinds) {
  const mine = runs.filter((r) => kinds.includes(r.kind) && r.startedAfterLastEdit);
  return mine.findLast((r, i) => failed(r) && !mine.slice(i + 1).some((p) => passed(p) && p.kind === r.kind && clears(p.command, r.command))) ?? null;
}
